// JS가 동작하면 no-js 클래스를 지운다 (JS가 없을 때는 경로 목록이 처음부터 보임)
document.documentElement.classList.remove('no-js');

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ===== CD 회전 =====
   CSS 애니메이션은 속도를 바꾸면 각도가 튀기 때문에,
   각도를 직접 계산해서 부드럽게 가속·감속한다. */
const disc = document.querySelector('.cd-disc');
const SLOW = 360 / 40;   // 평소: 40초에 한 바퀴 (deg/s)
const FAST = 360 / 0.8;  // 열렸을 때: 0.8초에 한 바퀴
let angle = 0;
let speed = SLOW;
let target = SLOW;
let last = performance.now();

function spin(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  speed += (target - speed) * (1 - Math.exp(-dt * 3)); // 목표 속도로 서서히 접근
  angle = (angle + speed * dt) % 360;
  disc.style.transform = `rotate(${angle}deg)`;
  requestAnimationFrame(spin);
}
if (!reduceMotion) requestAnimationFrame(spin);

/* ===== CD 내비게이션 ===== */
const cd = document.querySelector('.cd');
const menu = document.getElementById('cd-menu');

function openMenu() {
  cd.setAttribute('aria-expanded', 'true');
  menu.classList.add('is-open');
  target = FAST;
}
function closeMenu() {
  cd.setAttribute('aria-expanded', 'false');
  cd.classList.remove('is-armed');
  menu.classList.remove('is-open');
  target = SLOW;
}

// 터치: 첫 터치는 cd? 표시, 두 번째 터치에서 열기
// 마우스·키보드: 바로 열기 (cd?는 hover·focus로 이미 보임)
let lastPointer = 'mouse';
cd.addEventListener('pointerdown', (e) => { lastPointer = e.pointerType; });

cd.addEventListener('click', () => {
  if (cd.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    return;
  }
  if (lastPointer === 'touch' && !cd.classList.contains('is-armed')) {
    cd.classList.add('is-armed');
    return;
  }
  openMenu();
});

// 경로를 누르면 닫기 (이동은 a 태그의 href가 처리)
menu.addEventListener('click', (e) => {
  if (e.target.closest('a')) closeMenu();
});

// 바깥을 누르거나 Esc를 누르면 닫기
document.addEventListener('click', (e) => {
  if (!e.target.closest('.cd-wrap')) closeMenu();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeMenu();
});

/* ===== 헤더 프롬프트 =====
   스냅이 멈춘 장(지금 보이는 장)의 data-path / data-cmd를 표시한다.
   cd 링크를 누르면 이동하는 동안 그 명령을 먼저 보여 준다. */
const promptPath = document.querySelector('.prompt-path');
const promptCmd = document.querySelector('.prompt-cmd');
let promptTimer;

function showPrompt(path, cmd) {
  promptPath.textContent = path;
  promptCmd.textContent = cmd;
}

// 스크롤이 멈추면(120ms 동안 움직임 없음) 가장 가까운 장으로 갱신
function settlePrompt() {
  const el = pageEls[currentPage()];
  if (el) showPrompt(el.dataset.path, el.dataset.cmd);
}
window.addEventListener('scroll', () => {
  clearTimeout(promptTimer);
  promptTimer = setTimeout(settlePrompt, 120);
}, { passive: true });

// "cd …" 링크를 누르면 지금 위치에서 그 명령을 입력한 것처럼 표시
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const text = a.textContent.trim();
  if (!text.startsWith('cd ')) return;
  promptCmd.textContent = text;
  // 이미 그 장에 있어서 스크롤이 일어나지 않아도 원래 표시로 돌아오게 함
  clearTimeout(promptTimer);
  promptTimer = setTimeout(settlePrompt, 800);
});

/* ===== 헤더 배경 =====
   첫 화면에서는 투명하게 두어 CD가 잘리지 않게 하고, 스크롤하면 배경을 깐다. */
const header = document.querySelector('.site-header');
function updateHeader() {
  header.classList.toggle('is-scrolled', window.scrollY > 40);
}
window.addEventListener('scroll', updateHeader, { passive: true });
updateHeader();

/* ===== 한 장씩 넘기기 (PC만) =====
   조금 굴리면 화면이 살짝 밀렸다가 돌아오고,
   일정 거리(THRESHOLD) 이상 굴리면 다음 장으로 넘어간다.
   스마트폰은 CSS 스크롤 스냅을 그대로 쓴다. */
const isPC = window.matchMedia('(pointer: fine) and (min-width: 641px)');
const main = document.querySelector('main');
const THRESHOLD = 220;   // 넘어가는 데 필요한 누적 스크롤 거리(px)
const NUDGE_MAX = 24;    // 기준에 못 미칠 때 밀리는 최대 거리(px)
const DURATION = 600;    // 넘어가는 시간(ms)

let pages = [];          // 각 장의 스크롤 위치
let pageEls = [];        // 각 장의 요소 (프롬프트 표시용)
let acc = 0;             // 이번 동작에서 누적된 스크롤 거리
let animating = false;
let locked = false;      // 넘어간 직후 트랙패드 관성 입력을 무시하는 동안
let quietTimer, releaseTimer;

function measurePages() {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  pageEls = [...document.querySelectorAll('.hero, .project')];
  pages = pageEls.map((el) => el.offsetTop);
  if (pages[pages.length - 1] < max) {          // 맨 아래(cd ~)
    pages.push(max);
    pageEls.push(document.querySelector('.page-end'));
  }
}

function currentPage() {
  let best = 0;
  pages.forEach((y, i) => {
    if (Math.abs(y - window.scrollY) < Math.abs(pages[best] - window.scrollY)) best = i;
  });
  return best;
}

function easeOutQuint(t) { return 1 - Math.pow(1 - t, 5); }

function goTo(index) {
  index = Math.max(0, Math.min(pages.length - 1, index));
  const from = window.scrollY;
  const to = pages[index];
  setNudge(0);
  if (from === to) return;
  if (reduceMotion) { window.scrollTo(0, to); return; }

  animating = true;
  locked = true;
  const start = performance.now();
  function step(now) {
    const t = Math.min((now - start) / DURATION, 1);
    window.scrollTo(0, from + (to - from) * easeOutQuint(t));
    if (t < 1) requestAnimationFrame(step);
    else { animating = false; scheduleUnlock(); }
  }
  requestAnimationFrame(step);
}

// 넘어간 뒤 입력이 180ms 동안 없으면 잠금 해제 (트랙패드 관성 대책)
function scheduleUnlock() {
  clearTimeout(quietTimer);
  quietTimer = setTimeout(() => {
    if (animating) scheduleUnlock();
    else locked = false;
  }, 180);
}

function setNudge(px) {
  main.classList.toggle('is-dragging', px !== 0);
  main.style.transform = px ? `translateY(${px}px)` : '';
}

// 창(dialog)이 열려 있는지
function panelOpen() { return !!document.querySelector('dialog[open]'); }

// 요소가 그 방향으로 더 스크롤할 수 있는지 (셸 출력 안의 스크롤을 살리기 위해)
function canScroll(el, dy) {
  if (el.scrollHeight <= el.clientHeight) return false;
  return dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1;
}

function onWheel(e) {
  if (!isPC.matches) return;
  // 창이 열려 있으면 페이지를 넘기지 않음 (창 안의 스크롤은 그대로)
  if (panelOpen()) {
    if (!e.target.closest('dialog')) e.preventDefault();
    return;
  }
  // 셸 출력 안에서 스크롤할 내용이 남아 있으면 그쪽을 스크롤
  const out = e.target.closest('.shell-out');
  if (out && canScroll(out, e.deltaY)) return;
  e.preventDefault();

  // 넘어간 뒤에는 입력이 잠잠해질 때까지(180ms) 무시
  if (animating || locked) {
    scheduleUnlock();
    return;
  }

  const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
  acc += delta;

  if (Math.abs(acc) >= THRESHOLD) {
    const dir = Math.sign(acc);
    acc = 0;
    goTo(currentPage() + dir);
    return;
  }

  // 기준에 못 미치면 굴린 방향으로 살짝 밀기
  setNudge(-Math.sign(acc) * Math.min(NUDGE_MAX, Math.abs(acc) * 0.12));

  // 멈추면 제자리로
  clearTimeout(releaseTimer);
  releaseTimer = setTimeout(() => { acc = 0; setNudge(0); }, 200);
}

function onKey(e) {
  if (!isPC.matches) return;
  if (panelOpen()) return;
  if (e.target.closest('input, textarea, select')) return;
  if (e.key === ' ' && e.target.closest('button')) return; // 버튼 위의 스페이스는 버튼 동작
  const next = ['PageDown', 'ArrowDown'].includes(e.key) || (e.key === ' ' && !e.shiftKey);
  const prev = ['PageUp', 'ArrowUp'].includes(e.key) || (e.key === ' ' && e.shiftKey);
  if (!next && !prev && e.key !== 'Home' && e.key !== 'End') return;
  e.preventDefault();
  if (animating) return;
  if (e.key === 'Home') goTo(0);
  else if (e.key === 'End') goTo(pages.length - 1);
  else goTo(currentPage() + (next ? 1 : -1));
}

// 페이지 안 링크(#…)도 같은 방식으로 이동
function onAnchor(e) {
  if (!isPC.matches) return;
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const target = document.querySelector(a.getAttribute('href'));
  if (!target) return;
  e.preventDefault();
  const y = target.offsetTop;
  const index = pages.findIndex((p) => p === y);
  goTo(index >= 0 ? index : 0);
}

function setupPaging() {
  document.documentElement.classList.toggle('is-paging', isPC.matches);
  measurePages();
  if (isPC.matches) window.scrollTo(0, pages[currentPage()]);
  settlePrompt();
}

window.addEventListener('wheel', onWheel, { passive: false });
window.addEventListener('keydown', onKey);
document.addEventListener('click', onAnchor);
window.addEventListener('resize', setupPaging);
isPC.addEventListener('change', setupPaging);
setupPaging();


/* ===== 셸 장 =====
   입력한 명령을 해석해서 결과를 출력한다.
   judge·link는 창(dialog)을 열고, 닫을 때 마지막 결과를 한 줄 남긴다. */
const shellOut = document.getElementById('shell-out');
const shellForm = document.getElementById('shell-form');
const shellInput = document.getElementById('shell-input');
const shellSection = document.getElementById('shell');
const cmdHistory = [];
let historyPos = 0;

function print(cls, text, html = false) {
  const div = document.createElement('div');
  div.className = cls;
  if (html) div.innerHTML = text; else div.textContent = text;
  shellOut.appendChild(div);
  shellOut.scrollTop = shellOut.scrollHeight;
}

// 섹션 id로 이동 (PC는 한 장씩 넘기기, 스마트폰은 일반 스크롤)
function navigate(id) {
  const target = document.getElementById(id);
  if (!target) return;
  if (isPC.matches) {
    const i = pages.findIndex((p) => p === target.offsetTop);
    goTo(i >= 0 ? i : 0);
  } else {
    target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
  }
}

const DIRS = { 'vrc-outfit-shelf': 'vrc-outfit-shelf', swimfare: 'swimfare', shell: 'shell' };

// 使用技術: 上はこのサイトのプロジェクトで使ったもの、下はそれ以外の使用経験
const VOS = '<a href="#vrc-outfit-shelf">vrc-outfit-shelf</a>';
const SF = '<a href="#swimfare">swimfare</a>';
const USED = [
  ['go/', VOS], ['postgresql/', VOS], ['docker/', VOS],
  ['typescript/', SF], ['hono/', SF], ['cloudflare/', `${SF} (Workers・D1・KV)`], ['sqlite/', `${SF} (D1)`],
];
const OTHER = ['node.js/', 'aws/', 'nginx/', 'c#/', 'python/', 'swift/', 'unity/', 'blender/'];
const STACK_HTML =
  '<span class="dim"># このサイトのプロジェクトで使用</span>\n' +
  USED.map(([t, p]) => `${t.padEnd(13)}→ ${p}`).join('\n') +
  '\n\n<span class="dim"># その他の使用経験</span>\n' +
  `<span class="dim">${OTHER.join('  ')}</span>`;

const COMMANDS = {
  help() {
    print('res', [
      'help                 このリスト',
      'whoami               自己紹介',
      'ls [dir]             一覧（ls ~ でプロジェクト、ls stack で使用技術）',
      'cd <dir>             移動（cd ~ でトップへ）',
      'judge                割安・割高の判定を試す',
      'link                 アバターとアセットを対応付ける',
      'clear                出力を消す',
    ].join('\n'));
  },
  whoami() {
    print('res', 'STUDENT BACKEND DEVELOPER\nPARK UICHAN\n東洋大学 総合情報学部 3年');
  },
  ls(arg = '.') {
    const dir = arg.replace(/^\.\//, '').replace(/\/$/, '') || '.';
    if (dir === '.' || dir === 'shell' || dir === '~/shell') {
      // ~/shell の中身: 押すとそのまま実行
      print('res', '<a href="#" data-run="judge">judge</a>  <a href="#" data-run="link">link</a>  <a href="#" data-run="ls stack">stack/</a>', true);
    } else if (dir === '~' || dir === '..' || dir === '~/' ) {
      print('res', '<a href="#vrc-outfit-shelf">vrc-outfit-shelf/</a>  <a href="#swimfare">swimfare/</a>  shell/', true);
    } else if (dir === 'stack' || dir === '~/shell/stack') {
      print('res', STACK_HTML, true);
    } else {
      print('err', `ls: ${arg}: No such file or directory`);
    }
  },
  pwd() { print('res', '~/shell'); },
  clear() { shellOut.textContent = ''; },
  cd(arg = '~') {
    const dir = arg.replace(/^\.\//, '').replace(/\/$/, '');
    if (dir === '~' || dir === '' || dir === '..' || dir === '/') { navigate('top'); return; }
    if (dir === '.' || dir === 'shell') { print('res', ''); return; }
    if (dir === 'stack') { print('res', 'ls stack で中身を表示します。'); return; }
    if (DIRS[dir]) { navigate(DIRS[dir]); return; }
    print('err', `cd: no such file or directory: ${arg}`);
  },
  judge() { openPanel(judgePanel); },
  link() { openPanel(linkPanel); },
};

function run(line) {
  const text = line.trim();
  print('cmd', `<span class="shell-prompt">~/shell %</span> ${escapeHTML(text)}`, true);
  if (!text) return;
  cmdHistory.push(text);
  historyPos = cmdHistory.length;
  const [name, ...args] = text.split(/\s+/);
  const fn = COMMANDS[name];
  if (fn) fn(...args);
  else print('err', `zsh: command not found: ${name}`);
}

function escapeHTML(t) {
  return t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

shellForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const v = shellInput.value;
  shellInput.value = '';
  promptCmd.textContent = '';
  run(v);
});

// 입력하는 동안 헤더 프롬프트에도 같은 글자를 보여 줌
shellInput.addEventListener('input', () => { promptCmd.textContent = shellInput.value; });

// ↑↓로 입력 기록
shellInput.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp' && historyPos > 0) {
    e.preventDefault();
    shellInput.value = cmdHistory[--historyPos];
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    historyPos = Math.min(cmdHistory.length, historyPos + 1);
    shellInput.value = cmdHistory[historyPos] ?? '';
  }
});

// 버튼으로 명령 실행
document.querySelector('.shell-keys').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-cmd]');
  if (btn) run(btn.dataset.cmd);
});

// 출력 안의 ls 링크도 이동으로 처리 (onAnchor가 PC를, 여기서는 스마트폰을 처리)
shellOut.addEventListener('click', (e) => {
  const r = e.target.closest('a[data-run]');
  if (r) { e.preventDefault(); e.stopPropagation(); run(r.dataset.run); return; }
  const a = e.target.closest('a[href^="#"]');
  if (!a || isPC.matches) return;
  e.preventDefault();
  navigate(a.getAttribute('href').slice(1));
});

// 셸 장을 처음 볼 때 한 번 안내 (자동 포커스는 스마트폰 키보드가 튀어나오므로 하지 않음)
let greeted = false;
new IntersectionObserver((entries) => {
  if (greeted || !entries[0].isIntersecting) return;
  greeted = true;
  print('res', 'help で使えるコマンドを表示します。');
}, { threshold: 0.6 }).observe(shellSection);

/* ----- 창 공통 ----- */
const judgePanel = document.getElementById('judge-panel');
const linkPanel = document.getElementById('link-panel');
let lastResult = { judge: '', link: '' };

function openPanel(panel) {
  panel.showModal();
  if (panel === judgePanel) updateJudge(); // 열기만 하고 닫아도 현재 값을 결과로 남김
  if (panel === linkPanel) requestAnimationFrame(drawLinks);
}
document.querySelectorAll('.panel [data-close]').forEach((b) =>
  b.addEventListener('click', () => b.closest('dialog').close()));
// 창 바깥(배경)을 누르면 닫기
[judgePanel, linkPanel].forEach((d) => d.addEventListener('click', (e) => {
  if (e.target === d) d.close();
}));
judgePanel.addEventListener('close', () => {
  if (lastResult.judge) print('res ok', lastResult.judge);
  lastResult.judge = '';
});
linkPanel.addEventListener('close', () => {
  if (lastResult.link) print('res ok', lastResult.link);
  lastResult.link = '';
});

/* ----- judge: SwimFare와 같은 규칙 (±10%) ----- */
const CHEAP = -0.1, EXPENSIVE = 0.1;
const jAvg = document.getElementById('judge-avg');
const jNow = document.getElementById('judge-now');
const jDot = document.getElementById('judge-dot');
const fmt = (n) => Number(n).toLocaleString('ja-JP');

// 그림: 평균선은 y=60, 차이 ±60%를 위아래 ±50px로 (가격이 높을수록 위)
const yOf = (dev) => 60 - Math.max(-0.6, Math.min(0.6, dev)) * (50 / 0.6);
document.getElementById('judge-tol-hi').setAttribute('y1', yOf(EXPENSIVE));
document.getElementById('judge-tol-hi').setAttribute('y2', yOf(EXPENSIVE));
document.getElementById('judge-tol-lo').setAttribute('y1', yOf(CHEAP));
document.getElementById('judge-tol-lo').setAttribute('y2', yOf(CHEAP));
document.getElementById('judge-tol-label').setAttribute('y', 64); // 평균선 왼쪽

function updateJudge() {
  const avg = Number(jAvg.value), now = Number(jNow.value);
  const dev = (now - avg) / avg;
  const pct = Math.round(dev * 1000) / 10;
  const verdict = dev < CHEAP ? '割安' : dev > EXPENSIVE ? '割高' : '通常';
  document.getElementById('judge-avg-out').textContent = fmt(avg);
  document.getElementById('judge-now-out').textContent = fmt(now);
  const pctText = `${pct > 0 ? '+' : pct < 0 ? '−' : '±'}${Math.abs(pct).toFixed(1)}%`;
  document.getElementById('judge-pct').textContent = pctText;
  document.getElementById('judge-verdict').textContent = verdict;
  const res = document.querySelector('.judge-result');
  res.classList.toggle('is-normal', verdict === '通常');
  res.classList.toggle('is-expensive', verdict === '割高');
  jDot.setAttribute('cy', yOf(dev));
  lastResult.judge = `judge: 平均 ${fmt(avg)} / 今日 ${fmt(now)} → ${pctText} ${verdict}`;
}
jAvg.addEventListener('input', updateJudge);
jNow.addEventListener('input', updateJudge);
updateJudge();
lastResult.judge = ''; // 창을 연 적이 없으면 출력하지 않음

/* ----- link: vrc-outfit-shelf와 같은 규칙 (중복 연결은 오류로 하지 않음) ----- */
const links = new Set(['avatar_a|clothing_1', 'avatar_a|hair_1', 'avatar_b|clothing_1', 'avatar_b|accessory_1']);
const linkSvg = document.getElementById('link-lines');
const linkMsg = document.getElementById('link-msg');
let selectedAvatar = null;

function drawLinks() {
  const box = linkSvg.getBoundingClientRect();
  linkSvg.innerHTML = '';
  links.forEach((key) => {
    const [av, as] = key.split('|');
    const a = linkPanel.querySelector(`[data-avatar="${av}"]`).getBoundingClientRect();
    const b = linkPanel.querySelector(`[data-asset="${as}"]`).getBoundingClientRect();
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', a.right - box.left);
    line.setAttribute('y1', a.top + a.height / 2 - box.top);
    line.setAttribute('x2', b.left - box.left);
    line.setAttribute('y2', b.top + b.height / 2 - box.top);
    if (av === selectedAvatar) line.classList.add('is-hot');
    linkSvg.appendChild(line);
  });
}

linkPanel.addEventListener('click', (e) => {
  const btn = e.target.closest('.node-btn');
  if (!btn) return;
  linkMsg.classList.remove('is-ok');
  if (btn.dataset.avatar) {
    selectedAvatar = selectedAvatar === btn.dataset.avatar ? null : btn.dataset.avatar;
    linkPanel.querySelectorAll('[data-avatar]').forEach((b) =>
      b.classList.toggle('is-selected', b.dataset.avatar === selectedAvatar));
    linkMsg.textContent = selectedAvatar ? `${selectedAvatar} → 対応付けるアセットを選んでください。` : 'アバターを選んでから、アセットを選んでください。';
  } else {
    if (!selectedAvatar) { linkMsg.textContent = '先にアバターを選んでください。'; return; }
    const key = `${selectedAvatar}|${btn.dataset.asset}`;
    if (links.has(key)) {
      linkMsg.textContent = `${selectedAvatar} → ${btn.dataset.asset}：すでに対応付け済み（エラーにせず戻ります）`;
      lastResult.link = `link: ${selectedAvatar} → ${btn.dataset.asset} (すでに対応付け済み)`;
    } else {
      links.add(key);
      linkMsg.textContent = `${selectedAvatar} → ${btn.dataset.asset}：対応付けました`;
      linkMsg.classList.add('is-ok');
      lastResult.link = `link: ${selectedAvatar} → ${btn.dataset.asset} (対応付けました)`;
    }
  }
  drawLinks();
});
window.addEventListener('resize', () => { if (linkPanel.open) drawLinks(); });

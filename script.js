// JS enabled
document.documentElement.classList.remove('no-js');

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ===== CD spin ===== */
const disc = document.querySelector('.cd-disc');
const SLOW = 360 / 40;   // Idle speed
const FAST = 360 / 0.8;  // Open speed
let angle = 0;
let speed = SLOW;
let target = SLOW;
let last = performance.now();

function spin(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  speed += (target - speed) * (1 - Math.exp(-dt * 3)); // Ease to target
  angle = (angle + speed * dt) % 360;
  disc.style.transform = `rotate(${angle}deg)`;
  requestAnimationFrame(spin);
}
if (!reduceMotion) requestAnimationFrame(spin);

/* ===== CD navigation ===== */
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

// Touch: two taps
// Mouse: one click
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

// Close on select
menu.addEventListener('click', (e) => {
  if (e.target.closest('a')) closeMenu();
});

// Close outside
document.addEventListener('click', (e) => {
  if (!e.target.closest('.cd-wrap')) closeMenu();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeMenu();
});

/* ===== Header prompt ===== */
const promptPath = document.querySelector('.prompt-path');
const promptCmd = document.querySelector('.prompt-cmd');
let promptTimer;

function showPrompt(path, cmd) {
  promptPath.textContent = path;
  promptCmd.textContent = cmd;
}

// Update on settle
function settlePrompt() {
  const el = pageEls[currentPage()];
  if (el) showPrompt(el.dataset.path, el.dataset.cmd);
}
window.addEventListener('scroll', () => {
  clearTimeout(promptTimer);
  promptTimer = setTimeout(settlePrompt, 120);
}, { passive: true });

// Show cd command
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const text = a.textContent.trim();
  if (!text.startsWith('cd ')) return;
  promptCmd.textContent = text;
  // Restore prompt
  clearTimeout(promptTimer);
  promptTimer = setTimeout(settlePrompt, 800);
});

/* ===== Header background ===== */
const header = document.querySelector('.site-header');
function updateHeader() {
  header.classList.toggle('is-scrolled', window.scrollY > 40);
}
window.addEventListener('scroll', updateHeader, { passive: true });
updateHeader();

/* ===== PC paging ===== */
const isPC = window.matchMedia('(pointer: fine) and (min-width: 641px)');
const main = document.querySelector('main');
const THRESHOLD = 220;   // Page threshold
const NUDGE_MAX = 24;    // Nudge limit
const DURATION = 600;    // Page duration

let pages = [];          // Page offsets
let pageEls = [];        // Page elements
let acc = 0;             // Wheel total
let animating = false;
let locked = false;      // Inertia lock
let quietTimer, releaseTimer;

function measurePages() {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  pageEls = [...document.querySelectorAll('.hero, .project')];
  pages = pageEls.map((el) => el.offsetTop);
  if (pages[pages.length - 1] < max) {          // Page end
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

// Unlock later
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

// Panel open?
function panelOpen() { return !!document.querySelector('dialog[open]'); }

// Can scroll
function canScroll(el, dy) {
  if (el.scrollHeight <= el.clientHeight) return false;
  return dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1;
}

function onWheel(e) {
  if (!isPC.matches) return;
  // Panel open
  if (panelOpen()) {
    if (!e.target.closest('dialog')) e.preventDefault();
    return;
  }
  // Shell scroll
  const out = e.target.closest('.shell-out');
  if (out && canScroll(out, e.deltaY)) return;
  e.preventDefault();

  // Ignore inertia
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

  // Nudge
  setNudge(-Math.sign(acc) * Math.min(NUDGE_MAX, Math.abs(acc) * 0.12));

  // Reset
  clearTimeout(releaseTimer);
  releaseTimer = setTimeout(() => { acc = 0; setNudge(0); }, 200);
}

function onKey(e) {
  if (!isPC.matches) return;
  if (panelOpen()) return;
  if (e.target.closest('input, textarea, select')) return;
  if (e.key === ' ' && e.target.closest('button')) return; // Button space
  const next = ['PageDown', 'ArrowDown'].includes(e.key) || (e.key === ' ' && !e.shiftKey);
  const prev = ['PageUp', 'ArrowUp'].includes(e.key) || (e.key === ' ' && e.shiftKey);
  if (!next && !prev && e.key !== 'Home' && e.key !== 'End') return;
  e.preventDefault();
  if (animating) return;
  if (e.key === 'Home') goTo(0);
  else if (e.key === 'End') goTo(pages.length - 1);
  else goTo(currentPage() + (next ? 1 : -1));
}

// Anchor links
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


/* ===== Shell ===== */
const shellOut = document.getElementById('shell-out');
const shellForm = document.getElementById('shell-form');
const shellInput = document.getElementById('shell-input');
const shellSection = document.getElementById('shell');
const cmdHistory = [];
let historyPos = 0;

function shellPrint(cls, text, html = false) {
  const div = document.createElement('div');
  div.className = cls;
  if (html) div.innerHTML = text; else div.textContent = text;
  shellOut.appendChild(div);
  shellOut.scrollTop = shellOut.scrollHeight;
}

// Go to section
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

// Tech stack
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
    shellPrint('res', [
      'help                 このリスト',
      'whoami               自己紹介',
      'ls [dir]             一覧（ls ~ でプロジェクト、ls stack で使用技術）',
      'cd <dir>             移動（cd ~ でトップへ）',
      'theme [mode]         テーマ（dark / light / auto）',
      'judge                割安・割高の判定を試す',
      'link                 アバターとアセットを対応付ける',
      'clear                出力を消す',
    ].join('\n'));
  },
  whoami() {
    shellPrint('res', 'STUDENT BACKEND DEVELOPER\nPARK UICHAN\n東洋大学 総合情報学部 3年');
  },
  ls(arg = '.') {
    const dir = arg.replace(/^\.\//, '').replace(/\/$/, '') || '.';
    if (dir === '.' || dir === 'shell' || dir === '~/shell') {
      // Shell contents
      shellPrint('res', '<a href="#" data-run="judge">judge</a>  <a href="#" data-run="link">link</a>  <a href="#" data-run="ls stack">stack/</a>', true);
    } else if (dir === '~' || dir === '..' || dir === '~/' ) {
      shellPrint('res', '<a href="#vrc-outfit-shelf">vrc-outfit-shelf/</a>  <a href="#swimfare">swimfare/</a>  shell/', true);
    } else if (dir === 'stack' || dir === '~/shell/stack') {
      shellPrint('res', STACK_HTML, true);
    } else {
      shellPrint('err', `ls: ${arg}: No such file or directory`);
    }
  },
  pwd() { shellPrint('res', '~/shell'); },
  clear() { shellOut.textContent = ''; },
  donut() { startDonut(); },
  cd(arg = '~') {
    const dir = arg.replace(/^\.\//, '').replace(/\/$/, '');
    if (dir === '~' || dir === '' || dir === '..' || dir === '/') { navigate('top'); return; }
    if (dir === '.' || dir === 'shell') { shellPrint('res', ''); return; }
    if (dir === 'stack') { shellPrint('res', 'ls stack で中身を表示します。'); return; }
    if (DIRS[dir]) { navigate(DIRS[dir]); return; }
    shellPrint('err', `cd: no such file or directory: ${arg}`);
  },
  theme(mode) {
    const root = document.documentElement;
    if (!mode) { shellPrint('res', `theme: ${root.dataset.theme || 'auto'}`); return; }
    if (!['dark', 'light', 'auto'].includes(mode)) { shellPrint('err', 'usage: theme [dark|light|auto]'); return; }
    if (mode === 'auto') delete root.dataset.theme;
    else root.dataset.theme = mode;
    try { // Remember choice
      if (mode === 'auto') localStorage.removeItem('theme');
      else localStorage.setItem('theme', mode);
    } catch (e) { /* Storage blocked */ }
    shellPrint('res', `theme: ${mode}`);
    syncThemeKey();
  },
  judge() { openPanel(judgePanel); },
  link() { openPanel(linkPanel); },
};

function run(line) {
  stopDonut();
  const text = line.trim();
  shellPrint('cmd', `<span class="shell-prompt">~/shell %</span> ${escapeHTML(text)}`, true);
  if (!text) return;
  cmdHistory.push(text);
  historyPos = cmdHistory.length;
  const [name, ...args] = text.split(/\s+/);
  const fn = COMMANDS[name];
  if (fn) fn(...args);
  else shellPrint('err', `zsh: command not found: ${name}`);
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

// Mirror input
shellInput.addEventListener('input', () => { promptCmd.textContent = shellInput.value; });

// Input history
shellInput.addEventListener('keydown', (e) => {
  if (donutTimer !== null) { stopDonut(); if (e.key !== 'Enter') e.preventDefault(); return; } // Any key stops
  if (e.key === 'ArrowUp' && historyPos > 0) {
    e.preventDefault();
    shellInput.value = cmdHistory[--historyPos];
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    historyPos = Math.min(cmdHistory.length, historyPos + 1);
    shellInput.value = cmdHistory[historyPos] ?? '';
  }
});

// Command buttons
document.querySelector('.shell-keys').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-cmd]');
  if (btn) run(btn.dataset.cmd);
});

// Mobile ls links
shellOut.addEventListener('click', (e) => {
  const r = e.target.closest('a[data-run]');
  if (r) { e.preventDefault(); e.stopPropagation(); run(r.dataset.run); return; }
  const a = e.target.closest('a[href^="#"]');
  if (!a || isPC.matches) return;
  e.preventDefault();
  navigate(a.getAttribute('href').slice(1));
});

// First visit
let greeted = false;
new IntersectionObserver((entries) => {
  if (greeted || !entries[0].isIntersecting) return;
  greeted = true;
  shellPrint('res', 'help で使えるコマンドを表示します。');
}, { threshold: 0.6 }).observe(shellSection);

/* ----- Panels ----- */
const judgePanel = document.getElementById('judge-panel');
const linkPanel = document.getElementById('link-panel');
let lastResult = { judge: '', link: '' };

function openPanel(panel) {
  stopDonut();
  panel.showModal();
  if (panel === judgePanel) updateJudge(); // Keep result
  if (panel === linkPanel) { resetLinks(); requestAnimationFrame(drawLinks); }
}
document.querySelectorAll('.panel [data-close]').forEach((b) =>
  b.addEventListener('click', () => b.closest('dialog').close()));
// Backdrop close
[judgePanel, linkPanel].forEach((d) => d.addEventListener('click', (e) => {
  if (e.target === d) d.close();
}));
judgePanel.addEventListener('close', () => {
  if (lastResult.judge) shellPrint('res ok', lastResult.judge);
  lastResult.judge = '';
});
linkPanel.addEventListener('close', () => {
  if (lastResult.link) shellPrint('res ok', lastResult.link);
  lastResult.link = '';
});

/* ----- judge ----- */
const CHEAP = -0.1, EXPENSIVE = 0.1;
const jAvg = document.getElementById('judge-avg');
const jNow = document.getElementById('judge-now');
const jDot = document.getElementById('judge-dot');
const fmt = (n) => Number(n).toLocaleString('ja-JP');

// Figure scale
const yOf = (dev) => 60 - Math.max(-0.6, Math.min(0.6, dev)) * (50 / 0.6);
document.getElementById('judge-tol-hi').setAttribute('y1', yOf(EXPENSIVE));
document.getElementById('judge-tol-hi').setAttribute('y2', yOf(EXPENSIVE));
document.getElementById('judge-tol-lo').setAttribute('y1', yOf(CHEAP));
document.getElementById('judge-tol-lo').setAttribute('y2', yOf(CHEAP));
document.getElementById('judge-tol-label').setAttribute('y', 64); // Left label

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
lastResult.judge = ''; // Not opened

/* ----- link ----- */
const LINKS_INIT = ['avatar_a|clothing_1', 'avatar_a|hair_1', 'avatar_b|clothing_1', 'avatar_b|accessory_1'];
const LINK_HINT = 'アバターを選んでから、アセットを選んでください。';
let links = new Set(LINKS_INIT);
const linkSvg = document.getElementById('link-lines');
const linkMsg = document.getElementById('link-msg');
let selectedAvatar = null;

// Fresh state
function resetLinks() {
  links = new Set(LINKS_INIT);
  selectedAvatar = null;
  linkMsg.textContent = LINK_HINT;
  linkMsg.classList.remove('is-ok');
  syncLinkButtons();
}

// Selection marks
function syncLinkButtons() {
  linkPanel.querySelectorAll('[data-avatar]').forEach((b) =>
    b.classList.toggle('is-selected', b.dataset.avatar === selectedAvatar));
  linkPanel.querySelectorAll('[data-asset]').forEach((b) => {
    if (selectedAvatar) b.setAttribute('aria-pressed', links.has(`${selectedAvatar}|${b.dataset.asset}`));
    else b.removeAttribute('aria-pressed');
  });
}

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
    linkMsg.textContent = selectedAvatar
      ? `${selectedAvatar}：未対応のアセットを押すと対応付け、対応付け済みを押すと解除します。`
      : LINK_HINT;
  } else {
    if (!selectedAvatar) { linkMsg.textContent = '先にアバターを選んでください。'; return; }
    const pair = `${selectedAvatar} → ${btn.dataset.asset}`;
    const key = `${selectedAvatar}|${btn.dataset.asset}`;
    if (links.has(key)) { // Unlink
      links.delete(key);
      linkMsg.textContent = `${pair}：対応付けを解除しました`;
      lastResult.link = `link: ${pair} (解除しました)`;
    } else {
      links.add(key);
      linkMsg.textContent = `${pair}：対応付けました`;
      linkMsg.classList.add('is-ok');
      lastResult.link = `link: ${pair} (対応付けました)`;
    }
  }
  syncLinkButtons();
  drawLinks();
});
window.addEventListener('resize', () => { if (linkPanel.open) drawLinks(); });


/* ===== Donut ===== */
// After Sloane's donut.c
const DOUGH = '.,-~:;';  // Sparse, rough
const GLAZE = '-=+*#';   // Dense, smooth
let donutTimer = null;
let donutPre = null;

function donutFrame(A, B, W, H) {
  const out = new Array(W * H).fill(' ');
  const zbuf = new Array(W * H).fill(0);
  const tone = new Array(W * H).fill(0); // Dough or glaze
  const R1 = 1, R2 = 2, K2 = 5;
  const K1 = (W * K2 * 3) / (8 * (R1 + R2));
  const cA = Math.cos(A), sA = Math.sin(A), cB = Math.cos(B), sB = Math.sin(B);
  for (let t = 0; t < 6.283; t += 0.07) {
    const ct = Math.cos(t), st = Math.sin(t);
    const cx = R2 + R1 * ct, cy = R1 * st; // Circle point
    for (let p = 0; p < 6.283; p += 0.02) {
      const cp = Math.cos(p), sp = Math.sin(p);
      const x = cx * (cB * cp + sA * sB * sp) - cy * cA * sB;
      const y = cx * (sB * cp - sA * cB * sp) + cy * cA * cB;
      const ooz = 1 / (K2 + cA * cx * sp + cy * sA);
      const xp = Math.floor(W / 2 + K1 * ooz * x);
      const yp = Math.floor(H / 2 - K1 * ooz * y * 0.5); // Char aspect
      const L = cp * ct * sB - cA * ct * sp - sA * st + cB * (cA * st - ct * sA * sp);
      const i = xp + W * yp;
      if (L > 0 && yp >= 0 && yp < H && xp >= 0 && xp < W && ooz > zbuf[i]) {
        zbuf[i] = ooz;
        const tn = surface(p, st);
        const ramp = tn === 0 ? DOUGH : GLAZE;
        out[i] = ramp[Math.min(ramp.length - 1, Math.floor(L * ramp.length / 1.42))];
        tone[i] = tn;
      }
    }
  }
  let html = '';
  for (let r = 0; r < H; r++) {
    let run = '', cur = -1;
    for (let k = r * W; k < r * W + W; k++) {
      const tk = out[k] === ' ' ? cur : tone[k];
      if (tk !== cur) {
        if (run) html += cur > 0 ? `<span class="g">${run}</span>` : run;
        run = ''; cur = tk;
      }
      run += out[k];
    }
    if (run) html += cur > 0 ? `<span class="g">${run}</span>` : run;
    html += '\n';
  }
  return html;
}

// Glaze cover
function surface(p, st) {
  const edge = -0.05 + 0.12 * Math.sin(p * 7) + 0.08 * Math.sin(p * 13 + 1); // Wavy rim
  return -st < edge ? 0 : 1; // Dough or glaze
}

function startDonut() {
  stopDonut();
  donutPre = document.createElement('pre');
  donutPre.className = 'donut';
  donutPre.setAttribute('aria-label', 'donut');
  shellOut.appendChild(donutPre);
  // Fit width
  const probe = document.createElement('span');
  probe.textContent = '0'.repeat(10);
  donutPre.appendChild(probe);
  const cw = probe.getBoundingClientRect().width / 10 || 7;
  donutPre.textContent = '';
  const W = Math.max(28, Math.min(64, Math.floor(shellOut.clientWidth / cw) - 2));
  const H = Math.round(W * 0.42);
  let A = 1, B = 1;
  donutPre.innerHTML = donutFrame(A, B, W, H);
  shellOut.scrollTop = shellOut.scrollHeight;
  if (reduceMotion) return; // Still frame
  let last = 0;
  donutTimer = requestAnimationFrame(function tick(now) {
    if (now - last > 50) { // ~20fps
      last = now;
      A += 0.07; B += 0.03;
      donutPre.innerHTML = donutFrame(A, B, W, H);
    }
    donutTimer = requestAnimationFrame(tick);
  });
}

function stopDonut() {
  if (donutTimer === null) return;
  cancelAnimationFrame(donutTimer);
  donutTimer = null;
  shellPrint('dim', '^C');
}

// Stop offscreen
new IntersectionObserver((entries) => {
  if (!entries[0].isIntersecting) stopDonut();
}).observe(shellSection);

/* ===== CD overlap ===== */
const heroText = document.querySelector('.hero-text');
const cdBox = document.querySelector('.cd'); // Unrotated box
if (heroText && cdBox) {
  const over = heroText.cloneNode(true);
  over.className = 'hero-text hero-over';
  over.setAttribute('aria-hidden', 'true');
  heroText.appendChild(over);
  const fitOver = () => {
    const a = heroText.getBoundingClientRect(), d = cdBox.getBoundingClientRect();
    const r = d.width / 2;
    over.style.setProperty('--mx', `${d.left + r - a.left}px`);
    over.style.setProperty('--my', `${d.top + r - a.top}px`);
    over.style.setProperty('--mr', `${r}px`);
    over.style.setProperty('--mh', `${r * 0.065 * Math.SQRT2}px`); // Hole edge
  };
  fitOver();
  addEventListener('resize', fitOver);
  document.fonts.ready.then(fitOver);
}

/* ===== Theme key ===== */
const themeKey = document.getElementById('theme-key');
const osDark = matchMedia('(prefers-color-scheme: dark)');
function syncThemeKey() {
  if (!themeKey) return;
  const t = document.documentElement.dataset.theme;
  const dark = t ? t === 'dark' : osDark.matches;
  const cmd = `theme ${dark ? 'light' : 'dark'}`; // Opposite theme
  themeKey.dataset.cmd = cmd;
  themeKey.textContent = cmd;
}
syncThemeKey();
osDark.addEventListener('change', syncThemeKey);

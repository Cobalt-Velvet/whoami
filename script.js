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

function onWheel(e) {
  if (!isPC.matches) return;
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

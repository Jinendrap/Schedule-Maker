// Home gallery: a centre bubble with the specialisations orbiting around it, plus the count-up intro.
// Modelled on the template's Bubble Gallery: the ring turns slowly, eases to a stop on hover, bubbles
// open from behind the centre one after the intro, and a filter change re-stages them one by one.
import { reduced } from './motion.js';

const SIZES = [0.5, 0.36, 0.52, 0.5, 0.56, 0.46, 0.42];
const GAPS = [1, 1.8, 0.9, 2.2, 1.2, 1.9, 1.1];
const ease = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 4);
const wrap180 = (a) => ((a + 540) % 360) - 180;
const INTRO_EASE = 'cubic-bezier(.19,1,.22,1)';

export function mountGallery(host, { items, onOpen, onHover, orbitSeconds = 110 }) {
  host.innerHTML = '';
  const core = document.createElement('button');
  core.className = 'bub core'; core.type = 'button'; core.dataset.scramble = '';
  core.innerHTML = '<small>Start ↳</small><b>Upload<br>timetable</b>';
  host.appendChild(core);
  const n = items.length;
  const bubs = items.map((it, i) => {
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'bub'; el.dataset.c = String((i % 7) + 1); el.setAttribute('aria-label', it.name);
    el.innerHTML = `<small>[${it.idx}]</small><b>${it.short}</b>`;
    host.appendChild(el);
    return { it, el, i, ang: (i / n) * 360 + 20, vis: 0, target: 1, switchAt: 0, enter: 0, hot: 0, show: true };
  });
  let W = 0, H = 0, D0 = 0, k = 1, spin = 0, speed = 1, hovered = -1, coreHot = 0, raf = 0, last = performance.now(), t0 = null, started = false, alive = true;
  const measure = () => {
    W = host.clientWidth; H = host.clientHeight;
    D0 = Math.max(140, Math.min(W * 0.46, H * 0.29, 270));
    const ext = Math.max(...SIZES.map((s, i) => D0 / 2 + (D0 * s) / 2 + 22 * GAPS[i] * (D0 / 246) + (D0 * s) / 2));
    k = Math.min(1, (Math.min(W, H) / 2 - 14) / ext);
    core.style.width = core.style.height = `${D0 * k}px`;
    bubs.forEach((b) => { const s = D0 * SIZES[b.i % SIZES.length] * k; b.size = s; b.el.style.width = b.el.style.height = `${s}px`; b.el.style.fontSize = `${Math.max(10, Math.min(14, s / 8.5))}px`; });
  };
  const ro = new ResizeObserver(measure); ro.observe(host); measure();
  const delayOf = (b, cx, cy, ax, ay) => (0.26 + Math.hypot(ax - cx, ay - cy) / 1000) * 1000 + b.i * 40;

  const frame = (now) => {
    raf = 0;
    if (!alive) return;
    const dt = Math.min(64, now - last); last = now;
    const cx = W / 2, cy = H / 2 + 10;
    speed += ((hovered >= 0 || reduced() ? 0 : 1) - speed) * 0.06;
    spin += (dt / (orbitSeconds * 1000)) * 360 * speed;
    const vis = bubs.filter((b) => b.show); let slot = 0;
    bubs.forEach((b) => {
      if (b.show) { const want = (slot++ / Math.max(1, vis.length)) * 360 + 20; b.ang += wrap180(want - b.ang) * 0.08; }
      if (now >= b.switchAt) b.vis += ((b.show ? 1 : 0) - b.vis) * 0.14;
      const R = D0 * k / 2 + b.size / 2 + 22 * GAPS[b.i % GAPS.length] * (D0 / 246) * k;
      const a = ((b.ang + spin) * Math.PI) / 180, px = cx + R * Math.cos(a), py = cy + R * Math.sin(a);
      if (started) { if (t0 === null) t0 = now; b.enter = reduced() ? 1 : ease((now - t0 - delayOf(b, cx, cy, px, py)) / 1300); }
      const e = b.enter;
      const x = cx + (px - cx) * e, y = cy + (py - cy) * e;
      b.hot += ((hovered === b.i ? 1 : 0) - b.hot) * 0.14;
      const sc = Math.max(0.001, b.vis) * (1 + b.hot * 0.1);
      b.el.style.transform = `translate3d(${(x - b.size / 2).toFixed(1)}px, ${(y - b.size / 2).toFixed(1)}px, 0) scale(${sc.toFixed(3)})`;
      b.el.style.opacity = started ? String((hovered >= 0 && hovered !== b.i ? 0.4 : 1) * Math.min(1, b.vis * 1.5)) : '0';
      b.el.style.zIndex = hovered === b.i ? 4 : 2;
      b.el.style.pointerEvents = b.show && e > 0.6 ? 'auto' : 'none';
    });
    coreHot += ((hovered === -2 ? 1 : 0) - coreHot) * 0.14;
    const cs = (started ? 1 : 0.0) * (1 + coreHot * 0.04);
    core.style.transform = `translate3d(${(cx - (D0 * k) / 2).toFixed(1)}px, ${(cy - (D0 * k) / 2).toFixed(1)}px, 0) scale(${(started ? cs : 0.001).toFixed(3)})`;
    core.style.zIndex = 5;
    raf = requestAnimationFrame(frame);
  };
  const io = new IntersectionObserver((es) => { if (es[0].isIntersecting && !raf && alive) { last = performance.now(); raf = requestAnimationFrame(frame); } else if (!es[0].isIntersecting && raf) { cancelAnimationFrame(raf); raf = 0; } });
  io.observe(host);

  bubs.forEach((b) => {
    b.el.addEventListener('mouseenter', () => { hovered = b.i; b.el.classList.add('hot'); onHover && onHover(b.it); });
    b.el.addEventListener('mouseleave', () => { hovered = -1; b.el.classList.remove('hot'); onHover && onHover(null); });
    b.el.addEventListener('focus', () => { hovered = b.i; b.el.classList.add('hot'); onHover && onHover(b.it); });
    b.el.addEventListener('blur', () => { hovered = -1; b.el.classList.remove('hot'); onHover && onHover(null); });
    b.el.addEventListener('click', () => onOpen && onOpen(b.it));
  });
  core.addEventListener('mouseenter', () => { hovered = -2; core.classList.add('hot'); });
  core.addEventListener('mouseleave', () => { hovered = -1; core.classList.remove('hot'); });
  core.addEventListener('click', () => onOpen && onOpen(null));

  return {
    start() { if (started) return; started = true; t0 = null; if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } },
    setFilter(fn) {
      const now = performance.now(); let j = 0;
      bubs.forEach((b) => { b.show = fn(b.it); b.switchAt = now + j * 55; if (b.show) j++; });
    },
    destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); },
  };
}

/* ---------- intro: the name in the middle and a number counting to 100 ---------- */
let played = false;
export function playIntro({ name, line1, line2 }) {
  if (played || reduced()) { played = true; return Promise.resolve(); }
  played = true;
  return new Promise((resolve) => {
    const root = document.createElement('div');
    root.className = 'intro'; root.setAttribute('aria-hidden', 'true');
    root.innerHTML = `<div class="nm" data-f>${name}</div><div class="l1" data-f>${line1}</div><div class="l2" data-f>${line2}</div>
      <div class="num"><span class="col" data-col><span>0</span></span><span class="col" data-col><span>0</span></span><span class="col" data-col><span>0</span></span></div>
      <div class="bar"><i></i></div>`;
    document.body.appendChild(root); document.body.classList.add('intro-on');
    const cols = [...root.querySelectorAll('[data-col]')], bar = root.querySelector('.bar i'), fades = [...root.querySelectorAll('[data-f]')];
    const roll = (col, d) => {
      const old = col.lastElementChild, nx = document.createElement('span');
      nx.textContent = d;
      if (old) {
        Object.assign(old.style, { position: 'absolute', left: '0', top: '0' });
        const a = old.animate([{ transform: 'translateY(0%)' }, { transform: 'translateY(-110%)' }], { duration: 520, easing: INTRO_EASE, fill: 'both' });
        a.onfinish = () => old.remove();
      }
      col.appendChild(nx);
      nx.animate([{ transform: 'translateY(110%)' }, { transform: 'translateY(0%)' }], { duration: 520, easing: INTRO_EASE, fill: 'both' });
    };
    const total = 2400, start = performance.now(); let shown = '000';
    const step = (now) => {
      const t = Math.min(1, (now - start) / total), p = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const v = String(Math.round(p * 100)).padStart(3, '0');
      bar.style.transform = `scaleX(${p})`;
      for (let i = 0; i < 3; i++) if (v[i] !== shown[i]) roll(cols[i], v[i]);
      shown = v;
      if (t < 1) { requestAnimationFrame(step); return; }
      setTimeout(finish, 260);
    };
    const finish = () => {
      cols.forEach((c, j) => c.animate([{ transform: 'translateY(0%)' }, { transform: 'translateY(-110%)' }], { duration: 650, delay: j * 60, easing: 'cubic-bezier(.7,0,.84,0)', fill: 'forwards' }));
      fades.forEach((f, j) => f.animate([{ transform: f.classList.contains('nm') ? 'translate(-50%,-50%)' : 'none', opacity: 1 }, { transform: f.classList.contains('nm') ? 'translate(-50%,-150%)' : 'translateY(-120%)', opacity: 0 }], { duration: 800, delay: j * 30, easing: 'cubic-bezier(.7,0,.84,0)', fill: 'forwards' }));
      bar.style.transformOrigin = 'center'; bar.style.transition = 'transform .6s cubic-bezier(.83,0,.17,1)'; bar.style.transform = 'scaleX(0)';
      setTimeout(() => {
        root.style.transition = 'clip-path 1s cubic-bezier(.83,0,.17,1)'; root.style.clipPath = 'inset(0 0 100% 0)';
        document.body.classList.remove('intro-on');
        setTimeout(resolve, 350);
        setTimeout(() => root.remove(), 1100);
      }, 750);
    };
    requestAnimationFrame(step);
  });
}

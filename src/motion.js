// Motion, ported from the template's code files (Reveal, Scramble, SmoothScroll, Grain, Globe,
// LiveClock, MenuLinks, FormDropdown). Everything respects "prefers-reduced-motion".
const EASE = 'cubic-bezier(.19,1,.22,1)';
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const noHover = () => matchMedia('(hover: none)').matches;

/* ---------- smooth scroll (weight 0 = light, 1 = heavy) ---------- */
export function smoothScroll(weight = 0.5) {
  if (reduced() || noHover()) return;
  const ease = 0.16 - Math.min(1, Math.max(0, weight)) * 0.11;
  let target = scrollY, current = scrollY, lastSet = scrollY, raf = 0;
  const maxScroll = () => Math.max(0, document.documentElement.scrollHeight - innerHeight);
  const locked = () => document.body.classList.contains('menu-open') || document.body.classList.contains('intro-on');
  const scrollableInside = (el, dy) => {
    let n = el;
    while (n && n !== document.body && n !== document.documentElement) {
      const cs = getComputedStyle(n);
      if (/(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 1) {
        if ((dy > 0 && n.scrollTop + n.clientHeight < n.scrollHeight - 1) || (dy < 0 && n.scrollTop > 0)) return true;
      }
      n = n.parentElement;
    }
    return false;
  };
  const tick = () => {
    raf = 0;
    current += (target - current) * ease;
    if (Math.abs(target - current) < 0.4) current = target;
    lastSet = Math.round(current * 100) / 100;
    scrollTo(0, lastSet);
    if (current !== target) raf = requestAnimationFrame(tick);
  };
  addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.defaultPrevented || locked()) return;
    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 40; else if (e.deltaMode === 2) dy *= innerHeight;
    if (Math.abs(e.deltaX) > Math.abs(dy)) return;
    if (scrollableInside(e.target, dy)) return;
    e.preventDefault();
    if (!raf) { current = scrollY; if (Math.abs(target - current) > innerHeight) target = current; }
    target = Math.min(maxScroll(), Math.max(0, target + dy));
    if (!raf) raf = requestAnimationFrame(tick);
  }, { passive: false });
  addEventListener('scroll', () => {
    if (Math.abs(scrollY - lastSet) > 2) { if (raf) cancelAnimationFrame(raf); raf = 0; target = current = lastSet = scrollY; }
  }, { passive: true });
}

/* ---------- reveals ---------- */
const once = (opts, onHit) => {
  const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); onHit(e.target); } }), opts);
  return io;
};

function titleReveal(root) {
  const io = once({ threshold: 0 }, (el) => {
    void el.offsetWidth;
    const d = el.dataset.delay || 0;
    el.style.transition = `transform 1.25s ${EASE} ${d}s, clip-path 1.25s ${EASE} ${d}s`;
    el.style.transform = 'translateY(0%)';
    el.style.clipPath = 'inset(-20% -5% 0% -5%)';
  });
  root.querySelectorAll('[data-rv="title"]').forEach((el) => {
    el.style.transition = 'none';
    el.style.transform = 'translateY(100%)';
    el.style.clipPath = 'inset(-20% -5% 100% -5%)';
    io.observe(el);
  });
}

// Fires cb(el, indexInBatch) once each element's top edge has entered the viewport (measured directly,
// so it also works for table cells and for elements that are clipped while hidden).
function watch(els, bottomFrac, cb) {
  let pending = els.slice(), raf = 0;
  const off = () => { removeEventListener('scroll', kick); removeEventListener('resize', kick); };
  const check = () => {
    raf = 0;
    pending = pending.filter((e) => e.isConnected);
    const vh = innerHeight * bottomFrac;
    const hits = pending.filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < vh; });
    if (hits.length) {
      hits.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left);
      hits.forEach((e, i) => cb(e, i));
      pending = pending.filter((e) => !hits.includes(e));
    }
    if (!pending.length) off();
  };
  function kick() { if (!raf) raf = requestAnimationFrame(check); }
  addEventListener('scroll', kick, { passive: true }); addEventListener('resize', kick);
  kick(); setTimeout(kick, 350);
}

function shutterReveal(root) {
  const els = [...root.querySelectorAll('[data-rv="shutter"]')];
  els.forEach((el) => {
    el.style.transition = 'none';
    el.style.clipPath = 'inset(100% 0% 0% 0%)';
    const inner = el.querySelector('[data-rv-in]');
    if (inner) { inner.style.transition = 'none'; inner.style.transform = 'scale(1.25)'; }
  });
  watch(els, 0.92, (el) => {
    void el.offsetWidth;
    el.style.transition = `clip-path 1.4s ${EASE}`;
    el.style.clipPath = 'inset(0% 0% 0% 0%)';
    const inner = el.querySelector('[data-rv-in]');
    if (inner) { inner.style.transition = `transform 1.8s ${EASE}`; inner.style.transform = 'scale(1)'; }
    setTimeout(() => { el.style.clipPath = ''; el.style.transition = ''; }, 1500);
  });
}

// cards open like a bottom shutter, a row at a time, 0.08s apart; rounded to 32px while hovered
function gridReveal(root) {
  const cards = [...root.querySelectorAll('[data-card]')];
  if (!cards.length) return;
  cards.forEach((c) => { c.style.transition = 'none'; c.style.clipPath = 'inset(100% 0% 0% 0%)'; });
  watch(cards, 0.94, (c, i) => {
    const delay = i * 0.08;
    void c.offsetWidth;
    c.style.transition = `clip-path 1.3s ${EASE} ${delay}s`;
    c.style.clipPath = 'inset(0% 0% 0% 0%)';
    setTimeout(() => { c.style.clipPath = ''; c.style.transition = ''; }, (1.3 + delay) * 1000 + 60);
  });
}

/* ---------- text scramble (small links and buttons) ---------- */
const SCR = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
function scrambleText(root, onDone) {
  const nodes = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if ((n.nodeValue || '').trim()) nodes.push(n);
  if (!nodes.length) { onDone(); return () => {}; }
  const jobs = []; let total = 0;
  for (const node of nodes) {
    const chars = Array.from(node.nodeValue || '');
    const range = document.createRange();
    const wrap = document.createElement('span');
    wrap.style.whiteSpace = 'pre';
    const spans = []; let offset = 0;
    for (const ch of chars) {
      range.setStart(node, offset); range.setEnd(node, offset + ch.length);
      const w = range.getBoundingClientRect().width;
      offset += ch.length;
      const s = document.createElement('span');
      s.textContent = ch;
      Object.assign(s.style, { display: 'inline-block', width: `${w}px`, textAlign: 'center' });
      s.dataset.i = String(total++);
      spans.push(s); wrap.appendChild(s);
    }
    node.parentNode.replaceChild(wrap, node);
    jobs.push({ node, wrap, spans, chars });
  }
  const lead = 220, step = Math.max(30, Math.min(90, 700 / Math.max(1, total)));
  const start = performance.now();
  let raf = 0, last = 0, restored = false;
  const restore = () => {
    if (restored) return; restored = true; cancelAnimationFrame(raf);
    for (const j of jobs) if (j.wrap.parentNode) j.wrap.parentNode.replaceChild(j.node, j.wrap);
    onDone();
  };
  const tick = (now) => {
    const t = now - start;
    if (now - last > 60) {
      last = now;
      for (const j of jobs) j.spans.forEach((s, k) => {
        const ch = j.chars[k];
        if (ch.trim() === '' || t > lead + Number(s.dataset.i) * step) { s.textContent = ch; return; }
        if (Math.random() < 0.12) { s.textContent = ' '; return; }
        const g = SCR[Math.floor(Math.random() * SCR.length)];
        s.textContent = ch === ch.toLowerCase() && ch !== ch.toUpperCase() ? g.toLowerCase() : g;
      });
    }
    if (t < lead + total * step + 60) raf = requestAnimationFrame(tick); else restore();
  };
  raf = requestAnimationFrame(tick);
  return restore;
}
const running = new WeakMap();
const SCRAMBLE_SEL = '[data-scramble], .btn, .lk, .tabs button, .menu-btn b, .dd-list li';
function initScramble() {
  document.addEventListener('mouseover', (e) => {
    if (reduced() || noHover()) return;
    const el = e.target.closest && e.target.closest(SCRAMBLE_SEL);
    if (!el || el.contains(e.relatedTarget) || running.has(el) || el.querySelector('input,select,textarea') || el.disabled) return;
    running.set(el, scrambleText(el, () => running.delete(el)));
  });
}

/* ---------- letter roll (large links): every letter slides out as its copy slides in ---------- */
export function prepareRoll(root) {
  root.querySelectorAll('[data-roll]').forEach((el) => {
    if (el.dataset.rolled) return;
    el.dataset.rolled = '1';
    el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
    let k = 0;
    const nodes = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if ((n.nodeValue || '').trim() && !(n.parentElement && n.parentElement.closest('small'))) nodes.push(n);
    nodes.forEach((node) => {
      const frag = document.createDocumentFragment();
      Array.from(node.nodeValue.trim()).forEach((ch) => {
        if (ch === ' ') { frag.appendChild(document.createTextNode(' ')); return; }
        const w = document.createElement('span');
        w.className = 'rc'; w.setAttribute('aria-hidden', 'true'); w.style.setProperty('--i', k++);
        w.innerHTML = `<span>${ch}</span><span>${ch}</span>`;
        frag.appendChild(w);
      });
      node.parentNode.replaceChild(frag, node);
    });
  });
}

/* ---------- grain with a cursor-following glow ---------- */
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function makeTile(size, amount, color) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d'); const rand = rng(7);
  ctx.fillStyle = color;
  const specks = Math.round(size * size * amount * 0.06);
  for (let i = 0; i < specks; i++) {
    const x = Math.floor(rand() * size), y = Math.floor(rand() * size), big = rand() < 0.12;
    ctx.globalAlpha = big ? 0.25 + rand() * 0.25 : 0.15 + rand() * 0.6;
    ctx.fillRect(x, y, big ? 2 : 1, big ? 2 : 1);
  }
  return c.toDataURL('image/png');
}
function initGrain({ amount = 0.5, opacity = 0.4, tile = 220, drift = 10, glow = 280, glowStrength = 0.45 } = {}) {
  const host = document.getElementById('grain');
  if (!host) return;
  const cs = getComputedStyle(document.documentElement);
  const url = `url(${makeTile(tile, amount, cs.getPropertyValue('--grain').trim() || '#ffffff')})`;
  opacity = parseFloat(cs.getPropertyValue('--grain-opacity')) || opacity;
  host.innerHTML = '<div class="base"></div><div class="lit"></div>';
  const base = host.querySelector('.base'), light = host.querySelector('.lit');
  [base, light].forEach((d) => { d.style.backgroundImage = url; d.style.backgroundSize = `${tile}px ${tile}px`; d.style.inset = `-${drift + 2}px`; });
  base.style.opacity = opacity;
  light.remove();
  return; // the cursor glow and drift are switched off to keep the page calm
  if (reduced() || noHover()) return;
  const pad = drift + 2;
  let raf = 0, tx = 0, ty = 0, cx = 0, cy = 0, mx = -9999, my = -9999, lx = -9999, ly = -9999, on = 0, onT = 0;
  const frame = () => {
    raf = 0;
    cx += (tx - cx) * 0.08; cy += (ty - cy) * 0.08;
    lx = lx < -9000 ? mx : lx + (mx - lx) * 0.18; ly = ly < -9000 ? my : ly + (my - ly) * 0.18;
    on += (onT - on) * 0.1;
    base.style.transform = `translate3d(${cx.toFixed(2)}px, ${cy.toFixed(2)}px, 0)`;
    light.style.transform = base.style.transform;
    const m = `radial-gradient(circle ${glow}px at ${(lx - cx + pad).toFixed(1)}px ${(ly - cy + pad).toFixed(1)}px, #000 0%, rgba(0,0,0,.35) 45%, transparent 100%)`;
    light.style.maskImage = m; light.style.webkitMaskImage = m;
    light.style.opacity = (on * glowStrength).toFixed(3);
    if (Math.abs(tx - cx) > 0.05 || Math.abs(ty - cy) > 0.05 || Math.abs(mx - lx) > 0.3 || Math.abs(my - ly) > 0.3 || Math.abs(onT - on) > 0.005) raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  addEventListener('pointermove', (e) => {
    mx = e.clientX; my = e.clientY;
    tx = -((mx / Math.max(1, innerWidth)) - 0.5) * 2 * drift; ty = -((my / Math.max(1, innerHeight)) - 0.5) * 2 * drift;
    onT = 1; kick();
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { onT = 0; tx = ty = 0; kick(); });
}

/* ---------- wireframe globe ---------- */
export function mountGlobe(host, turnSeconds = 60) {
  if (!host || host.dataset.globe) return;
  host.dataset.globe = '1';
  const NS = 'http://www.w3.org/2000/svg', R = 100, TILT = (18 * Math.PI) / 180, M = 12;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '-102 -102 204 204'); svg.setAttribute('aria-hidden', 'true');
  const mk = (cx, cy, rx, ry) => { const e = document.createElementNS(NS, 'ellipse'); e.setAttribute('cx', cx); e.setAttribute('cy', cy); e.setAttribute('rx', rx); e.setAttribute('ry', ry); e.setAttribute('fill', 'none'); e.setAttribute('stroke', '#3c3c3a'); e.setAttribute('stroke-width', '0.35'); e.setAttribute('vector-effect', 'non-scaling-stroke'); svg.appendChild(e); return e; };
  mk(0, 0, R, R);
  [-60, -30, 0, 30, 60].forEach((lat) => {
    const p = (lat * Math.PI) / 180, rx = R * Math.cos(p);
    mk(0, R * Math.sin(p) * Math.cos(TILT), rx, rx * Math.sin(TILT) * 1.0 + 0.0001);
  });
  const mer = Array.from({ length: M }, () => mk(0, 0, R, R));
  host.appendChild(svg);
  if (reduced()) { mer.forEach((n, k) => n.setAttribute('rx', (Math.abs(Math.cos(0.35 + (k * Math.PI) / M)) * R).toFixed(2))); return; }
  const start = performance.now(), period = turnSeconds * 1000;
  let raf = 0, visible = true;
  const tick = (t) => {
    raf = 0;
    const phase = (((t - start) % period) / period) * Math.PI;
    mer.forEach((n, k) => n.setAttribute('rx', (Math.abs(Math.cos(phase + 0.35 + (k * Math.PI) / M)) * R).toFixed(2)));
    if (visible && host.isConnected) raf = requestAnimationFrame(tick);
  };
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; if (visible && !raf) raf = requestAnimationFrame(tick); }).observe(host);
  raf = requestAnimationFrame(tick);
}

/* ---------- animated dropdowns (wrap a native <select>) ---------- */
function closeAll(except) { document.querySelectorAll('.dd.open').forEach((d) => { if (d !== except) d.classList.remove('open'); }); }
function initDropdowns() {
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.dd-btn');
    if (btn) { const dd = btn.closest('.dd'); closeAll(dd); dd.classList.toggle('open'); btn.setAttribute('aria-expanded', dd.classList.contains('open')); return; }
    const li = e.target.closest('.dd-list li');
    if (li) {
      const dd = li.closest('.dd'), sel = dd.querySelector('select');
      dd.classList.remove('open');
      sel.value = li.dataset.v;
      setTimeout(() => sel.dispatchEvent(new Event('change', { bubbles: true })), 260);
      return;
    }
    closeAll(null);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(null); });
}
export function ddHtml(selectAttrs, options, value, placeholder, cls = '') {
  const cur = value ? options.find((o) => o.v === value) : null;
  return `<div class="dd ${cls}"><select class="sr" ${selectAttrs} tabindex="-1">${options.map((o) => `<option value="${o.v}"${o.v === value ? ' selected' : ''}>${o.t}</option>`).join('')}</select>
    <button type="button" class="dd-btn" aria-haspopup="listbox" aria-expanded="false"><span class="${cur ? '' : 'ph'}">${cur ? cur.t : placeholder}</span><svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2 4.2 6 8l4-3.8" stroke="currentColor" stroke-width="1.2"/></svg></button>
    <ul class="dd-list" role="listbox">${options.map((o, i) => `<li role="option" data-v="${o.v}" style="--i:${i}" class="${o.v === value ? 'sel' : ''}">${o.t}</li>`).join('')}</ul></div>`;
}

/* ---------- menu ---------- */
export function setMenu(open) {
  const b = document.body, m = document.querySelector('.menu');
  if (!m) return;
  clearTimeout(setMenu.t);
  b.classList.toggle('menu-open', open); m.classList.toggle('on', open);
  document.querySelector('.menu-btn').setAttribute('aria-expanded', open);
  if (open) setMenu.t = setTimeout(() => m.classList.add('ready'), 1700); else m.classList.remove('ready');
}

/* ---------- entry points ---------- */
export function initGlobalMotion() {
  initTheme(); initScramble(); initDropdowns(); smoothScroll(0.5);
}
export function initMotion(root) {
  prepareRoll(document.body);
  if (!reduced()) { titleReveal(root); shutterReveal(root); gridReveal(root); }
  root.querySelectorAll('[data-globe]').forEach((h) => mountGlobe(h));
}

/* ---------- theme: auto (follows the device), light or dark; remembered in this browser ---------- */
export const refreshGrain = () => initGrain();
export const themeMode = () => document.documentElement.dataset.mode || 'dark';
export function applyTheme(mode) {
  try { localStorage.setItem('sm-theme', mode); } catch (e) { /* private mode: not remembered */ }
  const root = document.documentElement, light = mode === 'light' || (mode === 'auto' && matchMedia('(prefers-color-scheme: light)').matches);
  root.dataset.mode = mode; root.dataset.theme = light ? 'light' : 'dark';
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = light ? '#f4f3ee' : '#000000';
  refreshGrain();
}
function initTheme() {
  applyTheme(themeMode());
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if (themeMode() === 'auto') applyTheme('auto'); });
}

import { createHub } from './hub.js';

/** Кадры камеры: точка сцены (u, v) на глубине d, её место в окне (ax, ay), высота окна h в пикселях игры. */
const WIDE = [
  { u: 470, v: 105, d: 14000, ax: .66, ay: .43, h: 236, lit: .14, show: 0 },
  { u: 195, v: 290, d: 547, ax: .285, ay: .7, h: 252, tx: 6, tz: -60, lit: .14, show: 1 },
  { u: 261, v: 270, d: 520, ax: .27, ay: .55, h: 168, tx: 4, tz: -60, lit: .14, show: 1 },
  { u: 545, v: 118, d: 3200, ax: .68, ay: .5, h: 196, lit: 1.08, show: 0 },
];
const TALL = [
  { u: 470, v: 180, d: 14000, ax: .5, ay: .5, h: 360, lit: .14, show: 1 },
  { u: 194, v: 300, d: 547, ax: .5, ay: .8, h: 356, tz: 110, lit: .14, show: 1 },
  { u: 246, v: 270, d: 520, ax: .5, ay: .79, h: 238, tz: -40, lit: .14, show: 1 },
  { u: 548, v: 118, d: 3200, ax: .5, ay: .4, h: 218, lit: 1.08, show: 1 },
];
const KEYS = ['u', 'v', 'ax', 'ay', 'h', 'tx', 'ty', 'tz', 'lit', 'show'];
const ease = (x) => x * x * x * (x * (x * 6 - 15) + 10);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** Место в рассказе: целое число, когда шаг стоит посередине экрана. */
function place(root, steps) {
  if (steps.length < 2) return 0;
  const r = root.getBoundingClientRect(), end = r.height - innerHeight, y = clamp(-r.top, 0, end);
  const stops = steps.map((s, i) => {
    if (!i || i === steps.length - 1) return i && end;
    const b = s.getBoundingClientRect(); return b.top - r.top + (b.height - innerHeight) / 2;
  });
  const i = Math.max(0, stops.findLastIndex((x, k) => x <= y && k < steps.length - 1));
  return i + clamp((y - stops[i]) / (stops[i + 1] - stops[i]) || 0);
}

/** Слова видны, пока камера рядом, и гаснут, когда она уходит дальше. */
function speak(steps, p) {
  steps.forEach((s, i) => {
    const last = i && i === steps.length - 1;
    s.firstElementChild.style.opacity = clamp(last ? (p - i + .2) / .14 : (.44 - Math.abs(p - i)) / .18);
  });
}

/** Без WebGL: под заголовком тот же первый кадр, а с началом рассказа вся сцена с героями. */
function flat(root, steps) {
  const first = root.querySelector('img'), scene = first.cloneNode();
  scene.className = 'whole'; scene.src = root.dataset.flat; first.after(scene);
  const tell = () => { const p = place(root, steps); speak(steps, p); scene.classList.toggle('on', p > .45); };
  addEventListener('scroll', tell, { passive: true }); addEventListener('resize', tell); tell();
}

export async function journey(root) {
  const canvas = root.querySelector('canvas'), steps = [...root.querySelectorAll('[data-step]')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let hub;
  try { hub = await createHub(canvas, { base: root.dataset.base }); } catch (e) { console.warn(e); flat(root, steps); return; }

  const now = {}, aim = { x: 0, y: 0 }, soft = { x: 0, y: 0 };
  const born = performance.now() / 1000; // камера трогается с места, где стоит неподвижный кадр
  let raf = 0, last = 0, moved = 0, slow = 0, seen = true;
  const target = () => {
    const shots = hub.aspect > 1.05 ? WIDE : TALL, p = place(root, steps);
    speak(steps, p);
    const i = Math.max(0, Math.min(Math.floor(p), steps.length - 2)), f = p - i;
    const k = calm ? Math.round(f) : ease(clamp((f - .18) / .64)); // между переходами камера стоит
    const a = shots[Math.min(i, shots.length - 1)], b = shots[Math.min(i + 1, shots.length - 1)], out = {};
    for (const q of KEYS) out[q] = (a[q] ?? 0) + ((b[q] ?? 0) - (a[q] ?? 0)) * k;
    // точки на разной глубине сводим через их видимые координаты
    out.d = Math.exp(Math.log(a.d) + (Math.log(b.d) - Math.log(a.d)) * k);
    return out;
  };
  const shot = (time, dt) => {
    const to = target(), rate = calm || now.u == null ? 1 : 1 - Math.exp(-dt / 140);
    for (const q of [...KEYS, 'd']) now[q] = now[q] == null ? to[q] : now[q] + (to[q] - now[q]) * rate;
    soft.x += (aim.x - soft.x) * .06; soft.y += (aim.y - soft.y) * .06;
    const sway = calm ? 0 : 1;
    Object.assign(hub.cam, now, {
      tx: now.tx + (soft.x * 26 + Math.sin((time - born) * .21) * 9) * sway, ty: now.ty + (soft.y * -8 + Math.sin((time - born) * .17) * 2) * sway,
    });
    hub.castle.material.uniforms.lit.value = now.lit;
    for (const h of Object.values(hub.heroes)) h.material.uniforms.show.value = clamp((now.show - .12) * 3.2);
    hub.render(calm ? 3.2 : time);
  };
  const loop = (t) => {
    raf = seen ? requestAnimationFrame(loop) : 0;
    const idle = t - moved > 1200;
    if (idle && t - last < 48) return; // сцена живёт в 8–10 кадрах, в покое 20 хватает с запасом
    const dt = Math.min(100, t - last); last = t;
    if (!idle && dt > 26) { if (++slow > 14) { hub.lighter(); slow = 0; } } else if (slow) slow--;
    shot(t / 1000, dt);
  };
  const wake = () => { moved = performance.now(); if (calm) shot(3.2, 0); };

  shot(performance.now() / 1000, 0);
  root.classList.add('ready');
  addEventListener('scroll', wake, { passive: true });
  addEventListener('resize', () => { hub.resize(); for (const q in now) now[q] = null; wake(); });
  if (calm) return;
  root.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; aim.x = e.clientX / innerWidth - .5; aim.y = e.clientY / innerHeight - .5; wake(); });
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !raf) raf = requestAnimationFrame(loop); }).observe(root);
  hub.moving();
}

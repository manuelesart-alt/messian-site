import { talk } from './talk.js';

/**
 * Кадры камеры: точка сцены (u, v) на глубине d, её место в окне (ax, ay), высота окна h в пикселях игры.
 * over: снизу стоит диалоговое окно, тогда h и ay считаются по свободной части экрана над ним.
 */
const WIDE = [
  { u: 470, v: 105, d: 14000, ax: .66, ay: .43, h: 236, show: 0 },
  { u: 168, v: 342, d: 547, ax: .36, ay: 1, h: 200, over: 1, low: 400, show: 1 },
  { u: 550, v: 92, d: 3200, ax: .62, ay: .5, h: 124, over: 1, tz: -480, show: 0 },
  { u: 545, v: 214, d: 3200, ax: .64, ay: 1, h: 200, over: 1, tz: -480, lit: 1.08, show: 0 },
];
const TALL = [
  { u: 480, v: 180, d: 14000, ax: .5, ay: .5, h: 360, show: 1 },
  { u: 160, v: 342, d: 547, ax: .5, ay: 1, h: 236, over: 1, low: 400, show: 1 },
  { u: 550, v: 92, d: 3200, ax: .5, ay: .46, h: 158, over: 1, tz: -330, show: 0 },
  { u: 548, v: 214, d: 3200, ax: .5, ay: 1, h: 204, over: 1, tz: -330, lit: 1.08, show: 0 },
];
const KEYS = ['u', 'v', 'ax', 'ay', 'h', 'tx', 'ty', 'tz', 'lit', 'show', 'over', 'low'];
const ease = (x) => x * x * x * (x * (x * 6 - 15) + 10);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** Остановки рассказа: насколько прокрутить сцену, чтобы шаг встал посередине экрана. */
function stops(root, steps) {
  const r = root.getBoundingClientRect(), end = r.height - innerHeight;
  return { y: clamp(-r.top, 0, end), at: steps.map((s, i) => {
    if (!i || i === steps.length - 1) return i && end;
    const b = s.getBoundingClientRect(); return b.top - r.top + (b.height - innerHeight) / 2;
  }) };
}
/** Место в рассказе: целое число, когда шаг стоит посередине экрана. */
function place(root, steps) {
  if (steps.length < 2) return 0;
  const { y, at } = stops(root, steps), i = Math.max(0, at.findLastIndex((x, k) => x <= y && k < steps.length - 1));
  return i + clamp((y - at[i]) / (at[i + 1] - at[i]) || 0);
}

/** Без WebGL: под заголовком тот же первый кадр, с началом рассказа вся сцена, затем та же картинка со стороны замка. */
function flat(root, steps) {
  const first = root.querySelector('img'), scene = first.cloneNode();
  scene.className = 'whole'; scene.src = root.dataset.flat; first.after(scene);
  const show = () => { root.dataset.shot = Math.min(2, Math.round(place(root, steps))); };
  addEventListener('scroll', show, { passive: true }); addEventListener('resize', show); show();
}

export async function journey(root) {
  const canvas = root.querySelector('canvas'), steps = [...root.querySelectorAll('[data-step]')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, title = steps[0].firstElementChild;
  let glide = 0;
  const voice = talk(root, {
    base: root.dataset.base, calm,
    next(i) { // ромб в окне: к следующей реплике, после последней дальше по странице
      glide = performance.now() + 2400;
      const { at } = stops(root, steps), top = root.getBoundingClientRect().top + scrollY;
      scrollTo({ top: i + 2 < steps.length ? top + at[i + 2] : top + root.offsetHeight, behavior: calm ? 'auto' : 'smooth' });
    },
  });
  // заголовок гаснет, когда камера уходит, и открывается диалоговое окно; трёхмерной сцены рассказ не ждёт
  const tell = () => { const p = place(root, steps); title.style.opacity = steps.length > 1 ? clamp((.4 - p) / .18) : 1; voice?.say(Math.round(p) - 1); };
  addEventListener('scroll', tell, { passive: true }); addEventListener('resize', tell); tell();
  let hub;
  try { hub = await (await import('./hub.js')).createHub(canvas, { base: root.dataset.base }); } catch (e) { console.warn(e); flat(root, steps); return; }

  const now = {}, aim = { x: 0, y: 0 }, soft = { x: 0, y: 0 };
  const born = performance.now() / 1000; // камера трогается с места, где стоит неподвижный кадр
  let raf = 0, last = 0, moved = 0, slow = 0, seen = true;
  const target = () => {
    const shots = hub.aspect > 1.05 ? WIDE : TALL, p = place(root, steps);
    const i = Math.max(0, Math.min(Math.floor(p), steps.length - 2)), f = p - i;
    const k = calm ? Math.round(f) : ease(clamp((f - .18) / .64)); // между переходами камера стоит
    const a = shots[Math.min(i, shots.length - 1)], b = shots[Math.min(i + 1, shots.length - 1)], out = {};
    for (const q of KEYS) out[q] = (a[q] ?? 0) + ((b[q] ?? 0) - (a[q] ?? 0)) * k;
    // точки на разной глубине сводим через их видимые координаты
    out.d = Math.exp(Math.log(a.d) + (Math.log(b.d) - Math.log(a.d)) * k);
    // окно занимает низ экрана: главное держим над ним
    const free = 1 - out.over * clamp(1 - (innerHeight - (voice?.height ?? 0)) / canvas.clientHeight, 0, .62);
    out.h /= free; out.ay *= free;
    return out;
  };
  const shot = (time, dt) => {
    const to = target(), rate = calm || now.u == null ? 1 : 1 - Math.exp(-dt / (performance.now() < glide ? 420 : 140));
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
    const idle = t - moved > 1200 && t > glide;
    if (idle && t - last < 48) return; // сцена живёт в 8–10 кадрах, в покое 20 хватает с запасом
    const dt = Math.min(100, t - last); last = t;
    if (!idle && dt > 26) { if (++slow > 14) { hub.lighter(); slow = 0; } } else if (slow) slow--;
    shot(t / 1000, dt);
  };
  const wake = () => { moved = performance.now(); if (calm) shot(3.2, 0); };

  shot(performance.now() / 1000, 0);
  root.classList.add('ready');
  addEventListener('scroll', wake, { passive: true });
  addEventListener('resize', () => { if (hub.resize()) for (const q in now) now[q] = null; wake(); });
  if (calm) return;
  root.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; aim.x = e.clientX / innerWidth - .5; aim.y = e.clientY / innerHeight - .5; wake(); });
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !raf) raf = requestAnimationFrame(loop); }).observe(root);
  hub.moving();
}

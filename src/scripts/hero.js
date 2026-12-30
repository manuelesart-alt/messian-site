import { createPortal } from './portal.js';

const VIEW = 840, TOP = 400; // система координат логотипа: ширина и верхний край

export function lightUp(hero) {
  if (!hero) return;
  const canvas = hero.querySelector('canvas'), win = hero.querySelector('[data-window]');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let first = !calm;
  try { first = first && !sessionStorage.getItem('intro'); sessionStorage.setItem('intro', '1'); } catch { /* хранилище закрыто */ }
  if (scrollY > 40) first = false;
  if (first) hero.classList.add('intro');

  let draw = null;
  try { draw = createPortal(canvas); } catch (e) { console.warn(e); }
  if (!draw) { hero.classList.add('no-gl', 'lit'); return; }

  let box, seen = true, raf = 0, last = 0, slow = 0, moved = 0, shift = 0;
  const aim = [0, 0], want = [0, 0], start = performance.now(), delay = first ? 1500 : 0;
  const measure = () => {
    const h = hero.getBoundingClientRect(), r = win.getBoundingClientRect(), s = win.offsetWidth / VIEW;
    box = { x: r.left - h.left + win.offsetWidth / 2, y: r.top - h.top - shift + TOP * s, scale: s, height: h.height };
  };
  const paint = (now) => {
    const time = (now - start) / 1000;
    const rise = calm ? 1 : Math.min(1, Math.max(0, (now - start - delay) / 2400));
    const past = Math.min(1, Math.max(0, scrollY / box.height));
    shift = calm ? 0 : past * box.height * .22;
    win.style.transform = shift ? `translate3d(0,${shift.toFixed(1)}px,0)` : '';
    draw({ x: box.x, y: box.y + shift, scale: box.scale, t: 20 + time, dawn: (1 - (1 - rise) ** 3) * (1 - past * .75), aim });
  };
  const loop = (now) => {
    raf = seen ? requestAnimationFrame(loop) : 0;
    // без движения хватает 30 кадров: свет плывёт медленно, батарея целее
    const idle = now - moved > 900;
    if (idle && now - last < 30) return;
    const dt = Math.min(100, now - last); last = now;
    if (!idle && dt > 26) { if (++slow > 12) { draw.lighter(); slow = 0; } } else if (slow) slow--;
    const sway = Math.sin(now * .00023) * .35;
    aim[0] += (want[0] + sway - aim[0]) * .05; aim[1] += (want[1] - aim[1]) * .05;
    paint(now);
  };

  measure();
  setTimeout(() => hero.classList.add('lit'), delay);
  // окно стоит в потоке страницы: следим за всем, что может его сдвинуть
  const watch = new ResizeObserver(() => { measure(); moved = performance.now(); if (calm) paint(moved); });
  for (const el of [hero, win, ...hero.querySelectorAll('h1, p')]) watch.observe(el);
  if (calm) return;
  addEventListener('scroll', () => { moved = performance.now(); }, { passive: true });
  hero.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    want[0] = (e.clientX / innerWidth - .5) * 2; want[1] = (e.clientY / innerHeight - .5) * 2; moved = performance.now();
  });
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !raf) raf = requestAnimationFrame(loop); }).observe(hero);
}

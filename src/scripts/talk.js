/**
 * Диалоговое окно: проводница рассказывает об игре, реплики сменяются по ходу прокрутки.
 * Текст всегда целиком есть в разметке, буквы только проявляются.
 */
import { guide } from './guide.js';

const SPEED = 42;                                                  // букв в секунду
const PAUSE = { ',': .14, ':': .2, ';': .2, '.': .34, '!': .34, '?': .34, '…': .4 }; // вдох на знаках препинания

/** Делит текст реплики на буквы: у каждой своё время появления. Разметка внутри строки остаётся как есть. */
function script(line) {
  const nodes = [], walk = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) nodes.push(walk.currentNode);
  const times = [], parts = [];
  let t = 0;
  for (const n of nodes) {
    const text = [...n.data], from = times.length, rest = document.createElement('span');
    text.forEach((c, i) => { times.push(t); t += 1 / SPEED + (/\s/.test(text[i + 1] ?? ' ') ? PAUSE[c] ?? 0 : 0); });
    rest.className = 'rest'; n.after(rest); parts.push({ said: n, rest, text, from });
  }
  const show = (count) => { for (const p of parts) { const k = Math.max(0, Math.min(p.text.length, count - p.from)), a = p.text.slice(0, k).join(''); if (p.said.data !== a) { p.said.data = a; p.rest.textContent = p.text.slice(k).join(''); } } };
  return { el: line, times, show, said: false };
}

export function talk(root, { base, calm, next }) {
  const box = root.querySelector('[data-talk]');
  if (!box) return null;
  const lines = [...box.querySelectorAll('[data-line]')].map(script), face = box.querySelector('canvas');
  let now = -1, start = 0, seen = true, draw = null, timer = 0, height = 0, known = '';
  /** Пиксель рисунка занимает целое число точек экрана, если для этого размер меняется незаметно. */
  const fit = () => {
    const r = devicePixelRatio || 1, size = [innerWidth, innerHeight, r].join();
    if (known !== size) {
      known = size;
      box.style.removeProperty('--k');
      const k = face.clientWidth / 88, whole = Math.max(1, Math.round(k * r)) / r;
      if (whole / k < 1.09 && whole / k > .85) box.style.setProperty('--k', `${whole}px`);
      box.style.setProperty('--p', `${whole}px`);
    }
    height = box.offsetHeight;
    root.style.setProperty('--talk', `${height}px`);
  };
  new ResizeObserver(fit).observe(box); addEventListener('resize', fit); fit();

  const line = () => lines[now];
  const finish = () => { const l = line(); if (l && !l.said) { l.said = true; l.show(Infinity); box.classList.remove('typing'); } };
  const beat = () => {
    const t = performance.now() / 1000, l = line();
    let voice = false;
    if (l && !l.said) {
      const past = t - start, k = l.times.findIndex((x) => x > past);
      l.show(k < 0 ? Infinity : k);
      if (k < 0) finish(); else voice = l.times[k] - past < .1;
    }
    draw?.(calm ? 1 : t, voice);
  };
  const run = () => {
    clearInterval(timer); timer = 0;
    if (!seen || now < 0) return;
    beat(); if (!calm) timer = setInterval(beat, 48);
  };
  /** Реплика под номером i, меньше нуля: окно закрыто. */
  const say = (i) => {
    i = Math.min(i, lines.length - 1);
    if (i === now) return;
    finish(); now = i;
    lines.forEach((l, k) => l.el.classList.toggle('on', k === i));
    box.classList.toggle('open', i >= 0);
    if (i >= 0) {
      if (calm) line().said = true;
      if (!line().said) { line().show(0); start = performance.now() / 1000 + (box.dataset.met ? .15 : .55); box.classList.add('typing'); }
      box.dataset.met = 1;
    }
    run();
  };
  box.addEventListener('click', () => { if (now < 0) return; if (line().said) next(now); else finish(); });
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }).observe(box);
  guide(face, base).then((d) => { draw = d; beat(); }).catch(() => {}); // без портрета слова остаются
  return { say, get height() { return height; } };
}

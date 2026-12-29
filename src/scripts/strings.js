/**
 * Струны: пять линий нотного стана, которые откликаются на касание.
 * Каждая линия — настоящая модель струны: сумма гармоник с затуханием, без звука.
 */
const LINES = 5, HARM = 12, POINTS = 90;

export function strings(canvas) {
  if (!canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) { canvas && still(canvas); return; }
  const c = canvas.getContext('2d');
  const amp = Array.from({ length: LINES }, () => new Float32Array(HARM));
  const age = new Float32Array(LINES), base = [3.1, 3.5, 3.9, 4.4, 5];
  let W = 0, H = 0, raf = 0, last = 0, prev = null, visible = false;

  const y = (i) => H * (.5 + (i - (LINES - 1) / 2) * .17);
  const size = () => {
    const d = Math.min(devicePixelRatio || 1, 2); W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); c.setTransform(d, 0, 0, d, 0, 0); frame();
  };
  const pluck = (i, at, force) => {
    // начальная форма струны — угол в точке щипка
    const p = Math.min(.96, Math.max(.04, at)), k = Math.exp(-age[i] * .9);
    for (let n = 1; n <= HARM; n++) amp[i][n - 1] = amp[i][n - 1] * k * .4 + force * Math.sin(n * Math.PI * p) * 2 / (n * n * p * (1 - p) * Math.PI ** 2);
    age[i] = 0; if (!raf && visible) { last = performance.now(); raf = requestAnimationFrame(loop); }
  };
  function frame() {
    c.clearRect(0, 0, W, H);
    for (let i = 0; i < LINES; i++) {
      const energy = Math.min(1, Math.abs(amp[i][0]) * Math.exp(-age[i] * .9) / 9);
      // несколько положений за кадр дают размытие, как у живой струны
      const passes = energy > .02 ? 4 : 1;
      for (let s = 0; s < passes; s++) {
        const t = age[i] + s * .011;
        c.beginPath();
        for (let q = 0; q <= POINTS; q++) {
          const x = q / POINTS; let v = 0;
          if (energy > .004) for (let n = 1; n <= HARM; n++) v += amp[i][n - 1] * Math.exp(-t * (.8 + n * .28)) * Math.cos(t * base[i] * 6.283 * n * (1 + n * n * .0004)) * Math.sin(n * Math.PI * x);
          c[q ? 'lineTo' : 'moveTo'](x * W, y(i) + v);
        }
        c.strokeStyle = `rgba(243,243,241,${(.26 + energy * .5) / (passes > 1 ? 2.1 : 1)})`; c.lineWidth = 1; c.stroke();
      }
    }
  }
  function loop(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now; let alive = false;
    for (let i = 0; i < LINES; i++) { age[i] += dt; if (Math.abs(amp[i][0]) * Math.exp(-age[i] * .9) > .12) alive = true; else amp[i].fill(0); }
    frame(); raf = alive && visible ? requestAnimationFrame(loop) : 0;
  }
  const strum = () => { for (let i = 0; i < LINES; i++) setTimeout(() => pluck(i, .22 + i * .05, H * .055), 130 * i); };

  const area = canvas.parentElement;
  area.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect(), now = { x: (e.clientX - r.left) / W, y: e.clientY - r.top };
    if (prev) for (let i = 0; i < LINES; i++) if ((prev.y - y(i)) * (now.y - y(i)) < 0) pluck(i, now.x, Math.sign(now.y - prev.y) * Math.min(H * .075, 4 + Math.abs(now.y - prev.y) * .9));
    prev = now;
  });
  area.addEventListener('pointerleave', () => { prev = null; });
  area.addEventListener('pointerup', () => { prev = null; });
  new ResizeObserver(size).observe(canvas);
  let greeted = false;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (e.intersectionRatio > .5 && !greeted) { greeted = true; strum(); } }, { threshold: [0, .5] }).observe(canvas);
}

function still(canvas) {
  const c = canvas.getContext('2d'); canvas.width = 200; canvas.height = 200; c.fillStyle = 'rgba(243,243,241,.3)';
  for (let i = 0; i < LINES; i++) c.fillRect(0, Math.round(200 * (.5 + (i - 2) * .17)), 200, 1);
}

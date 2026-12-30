/**
 * Проводница в окне замка. Рисунок в пикселях игры: каменный проём, люстра в глубине зала, спрайт героини
 * с картой нормалей. Свет мерцает, героиня дышит и моргает, губы двигаются, пока появляются слова.
 */
export const W = 88, H = 143;
const CX = 44, HALF = 38, SPRING = 85, FLOOR = 135; // ось проёма, полуширина, строка пят, строка подоконника
const DX = 18, DY = -29;                            // точка холста (x, y) это точка спрайта (x + DX, y + DY)

const hash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + .5) / 16);
const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
const hex = (s) => s.match(/../g).map((v) => parseInt(v, 16));
/** Расстояние до стрельчатого проёма: внутри меньше нуля. Дуги те же, что у окон на всём сайте. */
const lancet = (x, y) => (y >= SPRING ? Math.abs(x - CX) - HALF : Math.max(Math.hypot(x - CX - HALF * 1.5, y - SPRING), Math.hypot(x - CX + HALF * 1.5, y - SPRING)) - HALF * 2.5);

/* Веки и губы: пиксели поверх спрайта, строки «x y цвет». Полузакрытые глаза, закрытые, приоткрытый рот. */
const row = (y, x, ...c) => c.map((v, i) => [x + i, y, hex(v)]);
const L = 'efa68d', M = 'f2c2a9', S = 'fde2c6', K = '000000', B = '220b08', D = 'cd8e7c';
const HALFSHUT = [...row(39, 48, D, L, L, L, L, L, L, D), ...row(40, 47, K, K, L, M, M, M, M, M, L, L), ...row(41, 48, K, K, K, K, K, K, K, K, B),
  ...row(39, 68, D, L, L, L, L, L, L, D), ...row(40, 67, L, L, M, M, M, M, M, L, K, K), ...row(41, 67, B, K, K, K, K, K, K, K, K)];
const SHUT = [...row(39, 48, D, L, L, L, L, L, L, D), ...row(40, 47, K, D, L, M, M, M, M, M, L, L), ...row(41, 47, K, D, M, M, M, M, M, M, M, M, S), ...row(42, 48, K, K, M, M, M, M, M, K, B, S), ...row(43, 48, S, B, K, K, K, K, K, S, S), ...row(44, 48, S, S, D, L, L, L, D, S, S),
  ...row(39, 68, D, L, L, L, L, L, L, D), ...row(40, 66, S, L, L, M, M, M, M, M, L, D, K), ...row(41, 66, S, M, M, M, M, M, M, M, M, D, K), ...row(42, 66, S, B, K, M, M, M, M, M, K, K), ...row(43, 67, S, S, K, K, K, K, K, B, S), ...row(44, 67, S, S, D, L, L, L, D, S, S)];
const AJAR = [...row(55, 59, '561917', '3c0d0c', '3c0d0c', '3c0d0c', '561917'), ...row(56, 59, D, 'c1575a', 'de6d6d', 'c1575a', D), ...row(57, 59, M, 'd97472', 'd97472', 'd97472', M), ...row(58, 60, M, M, M)];

/* Люстра в глубине зала: огоньки и кованый обод */
const FLAMES = [[30, 31], [37, 28], [44, 27], [51, 28], [58, 31]];
const LUSTRE = new Set([...Array.from({ length: 15 }, (_, i) => [44, 9 + i]), ...FLAMES.flatMap(([x, y]) => [[x, y + 1], [x, y + 2]]), ...Array.from({ length: 29 }, (_, i) => [30 + i, Math.round(34 - 3.6 * Math.sqrt(Math.max(0, 1 - ((i - 14) / 14.5) ** 2)))])].map(([x, y]) => y * W + x));

const pixels = async (url) => {
  const im = new Image(); im.src = url; await im.decode();
  const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  return g.getImageData(0, 0, c.width, c.height);
};

/** Каменная кладка проёма: лунный свет слева сверху, у каждого камня свой тон. */
function stone(x, y, d) {
  const sill = y >= FLOOR;
  let block, seam;
  if (sill) { const k = x + (y > FLOOR + 3 ? 11 : 0); block = Math.floor(k / 22) + (y > FLOOR + 3 ? 40 : 60); seam = k % 22 === 0 || y === FLOOR + 4; }
  else if (y >= SPRING) { block = Math.floor((y - SPRING) / 10) + (x < CX ? 0 : 20); seam = (y - SPRING) % 10 === 0; }
  else { const a = Math.atan2(SPRING - y, (x < CX ? 1 : -1) * (CX - x) + HALF * 1.5) * (HALF * 2.5 + 3); block = 80 + Math.floor(a / 10) + (x < CX ? 0 : 30); seam = Math.floor(a) % 10 === 0; }
  const edge = sill ? (y === FLOOR ? 1 : y === H - 1 ? -1 : 0) : d >= 5 ? (x < CX ? 1 : -.4) : d < 1 ? (x < CX ? -.9 : .5) : 0;
  const tone = .44 + hash(block, 7) * .2 + edge * .22 - (seam ? .24 : 0) + (hash(x, y) - .5) * .07;
  const k = Math.max(0, Math.round(tone * 9) / 9);
  return [132 * k, 150 * k, 178 * k];
}

/** Готовит портрет, возвращает draw(время, говорит ли). */
export async function guide(canvas, base) {
  const [art, nrm] = await Promise.all([pixels(`${base}guide.webp`), pixels(`${base}guide-n.webp`)]);
  const small = document.createElement('canvas'); small.width = W; small.height = H;
  const g = small.getContext('2d'), out = g.createImageData(W, H), px = out.data, view = canvas.getContext('2d');
  const wall = [], dist = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = lancet(x + .5, y + .5); dist[y * W + x] = y >= FLOOR ? 9 : d;
    wall.push((y >= FLOOR || (d >= 0 && d < 6)) ? stone(x, y, d) : null);
  }
  const aw = art.width, ah = art.height, A = art.data, N = nrm.data;
  const solid = (x, y) => x >= 0 && y >= 0 && x < aw && y < ah && A[(y * aw + x) * 4 + 3] > 0;
  const rim = (x, y) => (!solid(x - 1, y) || !solid(x + 1, y) || !solid(x, y - 1) ? 1 : !solid(x - 2, y) || !solid(x + 2, y) || !solid(x, y - 2) ? .35 : 0);

  // всё, что не меняется от кадра к кадру, считаем один раз: свет зала и две позы, вдох и выдох
  const hall = new Float32Array(W * H), fire = new Uint8Array(W * H), deep = dist.map((d) => Math.min(1, .4 - d / 6)); // у камня темнее: проём глубокий
  const poses = [0, 1].map((up) => ({ at: new Int32Array(W * H).fill(-1), light: new Float32Array(W * H), edge: new Float32Array(W * H), up }));
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    if (wall[i] || dist[i] >= 0) continue;
    hall[i] = .16 + Math.exp(-Math.hypot((x - CX) * 1.15, y - 92) / 30) * .9;
    for (const [fx, fy] of FLAMES) { hall[i] += Math.exp(-Math.hypot(x - fx, y - fy) / 5.5) * .62; if (x === fx && y <= fy && y > fy - 3) fire[i] = 1 + fy - y; }
    if (!fire[i] && LUSTRE.has(i)) fire[i] = 9;
    for (const p of poses) {
      const sx = x + DX, sy = y + DY + (y < 96 ? p.up : 0); if (!solid(sx, sy)) continue;
      const j = sy * aw + sx, lx = 22 - x, ly = y - 88, lz = 64, n = Math.hypot(lx, ly, lz); // свеча перед ней, чуть левее
      p.at[i] = j; p.edge[i] = rim(sx, sy) * (y < 110 ? 1 : .4); // тёплый ободок по краю волос и плеч
      p.light[i] = Math.max(0, ((N[j * 4] / 127.5 - 1) * lx + (N[j * 4 + 1] / 127.5 - 1) * ly + (N[j * 4 + 2] / 127.5 - 1) * lz) / n) / (1 + (n * n) / 26000);
    }
  }
  const patched = (list) => { const m = new Map(); for (const [x, y, c] of list) m.set(y * aw + x, c); return m; };
  const lids = [null, patched(HALFSHUT), patched(SHUT)], mouth = patched(AJAR);
  let blink = 2.4, was = '';
  return (t, talking = false) => {
    if (t > blink + .2) blink = t + 1.8 + hash(Math.floor(t * 9), 9) * 3.6;
    const q = Math.floor(t * 9), b = t - blink, eye = b < 0 ? 0 : b < .05 || b > .15 ? 1 : 2, open = talking && hash(Math.floor(t * 8.5), 5) > .42, pose = poses[Math.sin(t * 1.7) > .1 ? 1 : 0];
    const now = [q, eye, open, pose.up, canvas.clientWidth].join(); if (now === was) return; was = now;
    const flick = .9 + .07 * Math.sin(q * .9) + .1 * (hash(q, 3) - .5), lid = lids[eye], lip = open ? mouth : null;
    for (let i = 0, o = 0; i < W * H; i++, o += 4) {
      const s = wall[i], j = pose.at[i], z = deep[i];
      if (s) { px[o] = s[0]; px[o + 1] = s[1]; px[o + 2] = s[2]; px[o + 3] = 255; continue; }
      if (dist[i] >= 0) continue;
      px[o + 3] = 255;
      if (j >= 0) {
        const p = lid?.get(j) ?? lip?.get(j), f = Math.round(pose.light[i] * flick * 14) / 14, e = pose.edge[i] * flick;
        px[o] = ((p ? p[0] : A[j * 4]) * (.24 + f * 1.04) + 150 * e) * z; px[o + 1] = ((p ? p[1] : A[j * 4 + 1]) * (.25 + f * .87) + 74 * e) * z; px[o + 2] = ((p ? p[2] : A[j * 4 + 2]) * (.33 + f * .68) + 28 * e) * z;
      } else if (fire[i] === 9 || (fire[i] === 3 && hash(q, i % W) <= .45)) { px[o] = 30; px[o + 1] = 20; px[o + 2] = 20; } else if (fire[i]) {
        px[o] = 255; px[o + 1] = fire[i] > 1 ? 168 : 226; px[o + 2] = fire[i] > 1 ? 70 : 150;
      } else {
        const k = Math.max(0, Math.floor(hall[i] * flick * 7 + bayer(i % W, Math.floor(i / W))) / 7) * Math.min(1, z + .25);
        px[o] = 13 + 200 * k; px[o + 1] = 10 + 104 * k * (.62 + .38 * k); px[o + 2] = 17 + 40 * k * k;
      }
    }
    g.putImageData(out, 0, 0);
    // каждый пиксель игры занимает целое число точек экрана, дробный размер дотягивает браузер
    const n = Math.max(1, Math.ceil(canvas.clientWidth / W * Math.min(devicePixelRatio || 1, 4) - .02));
    if (canvas.width !== W * n) { canvas.width = W * n; canvas.height = H * n; }
    view.imageSmoothingEnabled = false; view.drawImage(small, 0, 0, W * n, H * n);
  };
}

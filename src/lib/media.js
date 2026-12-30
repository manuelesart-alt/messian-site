import { getImage } from 'astro:assets';
import sharp from 'sharp';
import { existsSync, mkdirSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { asset } from './i18n.js';

// Всё, что загружено в src/media (в том числе из админки), сжимается при сборке.
const files = import.meta.glob('/src/media/**/*.{jpg,jpeg,png,webp,gif,JPG,JPEG,PNG,WEBP}', { eager: true, import: 'default' });

const key = (path) => '/' + String(path || '').trim().replace(/^\/+/, '');
export const local = (path) => files[key(path)] ?? null;

/* ---------- кадры из видео ---------- */
const CACHE = join(process.cwd(), 'node_modules/.cache/messian-thumbs');
const made = (globalThis.messianThumbs ??= new Map()); // готовые файлы, их забирает astro.config.mjs
const asked = new Map();

async function get(url, type) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(9000) });
    if (!r.ok || !(r.headers.get('content-type') || '').startsWith(type)) return null;
    return type === 'image/' ? Buffer.from(await r.arrayBuffer()) : await r.json();
  } catch { return null; }
}
const sources = {
  // для окна нужен чистый кадр из середины видео, для плеера обложка, которую выбрал автор
  youtube: (p, scene) => p.id && [scene && `https://i.ytimg.com/vi/${p.id}/maxres2.jpg`, `https://i.ytimg.com/vi/${p.id}/maxresdefault.jpg`, `https://i.ytimg.com/vi/${p.id}/hqdefault.jpg`],
  drive: (p) => [`https://drive.google.com/thumbnail?id=${p.id}&sz=w1920`],
  vimeo: async (p) => [(await get(`https://vimeo.com/api/oembed.json?width=1920&url=${encodeURIComponent(p.href)}`, 'application/json'))?.thumbnail_url],
};
async function take(player, scene) {
  const name = `${player.kind}-${player.id}${scene && player.kind === 'youtube' ? '-scene' : ''}`, path = join(CACHE, `${name}.jpg`);
  if (existsSync(path)) return `thumb:${name}`;
  for (const url of (await sources[player.kind](player, scene)) || []) {
    const buf = url && (await get(url, 'image/'));
    if (!buf) continue;
    try {
      const { width, height } = await sharp(buf).metadata();
      if (width < 320) continue;
      // у запасной картинки YouTube 4:3 чёрные полосы сверху и снизу
      const cut = url.includes('hqdefault') ? sharp(buf).extract({ left: 0, top: Math.round((height - width * 9 / 16) / 2), width, height: Math.round(width * 9 / 16) }) : sharp(buf);
      mkdirSync(CACHE, { recursive: true });
      await writeFile(path, await cut.jpeg({ quality: 92 }).toBuffer());
      console.log(`[картинки] кадр из видео: ${name}, ${width}×${height}`);
      return `thumb:${name}`;
    } catch { /* следующая */ }
  }
  return '';
}
/** Кадр из видео по ссылке. Скачивается один раз при сборке; нет сети или картинки: пустая строка. */
export function thumb(player, scene = false) {
  if (!player || !sources[player.kind]) return '';
  const id = `${player.src} ${scene}`;
  if (!asked.has(id)) asked.set(id, take(player, scene));
  return asked.get(id);
}

const fileOf = (path) => (String(path).startsWith('thumb:') ? join(CACHE, `${path.slice(6)}.jpg`) : join(process.cwd(), key(path)));

const exists = (path) => path && !/^https?:/.test(path) && existsSync(fileOf(path));

/** Картинка работы: своя, а если её нет, кадр из видео. Во весь экран нужна широкая: маленькая вертикальная не годится. */
export async function artwork(work, wide = false) {
  const own = local(work.cover) ? work.cover : '';
  if (wide && local(work.wide)) return work.wide;
  if (wide && own && local(own).width < 1000) return (await thumb(work.player, true)) || own;
  return own || thumb(work.player, true);
}

/** Картинка для ссылки в мессенджерах: окно работы горит в темноте. */
export async function card(path, name) {
  if (!exists(path)) return '';
  const file = `card-${name}.jpg`, W = 1200, H = 630, w = 300, h = 516, x = (W - w) / 2, y = 44;
  const arch = (d) => `M${d} ${h - d}V300A375 375 0 0 1 ${w / 2} ${d * 1.6}A375 375 0 0 1 ${w - d} 300V${h - d}Z`, gem = (cx) => `M${cx} ${y + h - 14}l8 14l-8 14l-8-14Z`;
  if (!made.has(file)) {
    made.set(file, (async () => {
      const src = await readFile(fileOf(path)), mask = Buffer.from(`<svg width="${w}" height="${h}"><path d="${arch(9)}"/></svg>`);
      const pane = await sharp(await sharp(src).rotate().resize(w, h, { fit: 'cover', position: 'bottom' }).ensureAlpha().toBuffer()).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
      const light = await sharp(await sharp(src).rotate().resize(24, 14, { fit: 'cover' }).modulate({ saturation: 1.3 }).toBuffer()).resize(W, H, { fit: 'fill', kernel: 'cubic' }).blur(60).linear(.34, 0).toBuffer();
      const shade = Buffer.from(`<svg width="${W}" height="${H}"><defs><radialGradient id="g" cx=".5" cy=".56" r=".52"><stop offset="0" stop-color="#0b0b0c" stop-opacity="0"/><stop offset="1" stop-color="#0b0b0c"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`);
      const edge = Buffer.from(`<svg width="${W}" height="${H}"><path transform="translate(${x} ${y})" d="${arch(0).replace(/Z$/, '')}" fill="none" stroke="#f3f3f1" stroke-width="2"/><path d="${gem(x)}${gem(x + w)}" fill="#f3f3f1"/></svg>`);
      return sharp(light).composite([{ input: shade }, { input: pane, left: x, top: y }, { input: edge }]).jpeg({ quality: 84 }).toBuffer();
    })());
  }
  await made.get(file);
  return asset(`thumbs/${file}`);
}

/* ---------- наборы размеров ---------- */
const fit = (widths, max) => [...new Set(widths.filter((w) => w < max).concat(Math.min(max, Math.max(...widths))))];

async function ownPicture(path, widths, quality) {
  const src = fileOf(path), name = src.split(/[\\/]/).pop().replace(/\.\w+$/, ''), { width, height } = await sharp(src).metadata(), list = fit(widths, width);
  const out = await Promise.all(list.map(async (w) => {
    const file = `${name}-${w}.webp`;
    if (!made.has(file)) made.set(file, sharp(src).resize(w).webp({ quality }).toBuffer());
    await made.get(file); return `${asset(`thumbs/${file}`)} ${w}w`;
  }));
  return { src: out.at(-1).split(' ')[0], srcset: out.join(', '), width, height };
}

/** Готовый набор картинок: {src, srcset, width, height} или null, если файла нет. */
export async function picture(path, widths = [480, 800, 1200], quality = 76) {
  if (!path) return null;
  if (/^(thumb:|\/public\/)/.test(path)) return ownPicture(path, widths, quality);
  if (/^https?:/.test(path)) return { src: path };
  const meta = local(path);
  if (!meta) return null;
  const list = fit(widths, meta.width);
  const out = await Promise.all(list.map((width) => getImage({ src: meta, width, format: 'webp', quality })));
  return { src: out.at(-1).src, width: meta.width, height: meta.height, srcset: out.map((o, i) => `${o.src} ${list[i]}w`).join(', ') };
}

/** Насколько осветлить или притушить чёрно-белую версию, чтобы все обложки были одного тона. */
export async function tone(path, target = 58) {
  if (!exists(path)) return 1;
  const { channels } = await sharp(await readFile(fileOf(path))).greyscale().stats();
  return +Math.min(2.4, Math.max(.55, target / Math.max(channels[0].mean, 8))).toFixed(2);
}

/** Крошечная размытая копия: из неё получается цветной отсвет на полу. */
export async function glow(path) {
  if (!exists(path)) return '';
  const buf = await sharp(await readFile(fileOf(path))).rotate().resize(12, 18, { fit: 'cover' }).modulate({ saturation: 1.25 }).webp({ quality: 60 }).toBuffer();
  return `data:image/webp;base64,${buf.toString('base64')}`;
}

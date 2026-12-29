import { getImage } from 'astro:assets';
import sharp from 'sharp';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

// Всё, что загружено в src/media (в том числе из админки), сжимается при сборке.
const files = import.meta.glob('/src/media/**/*.{jpg,jpeg,png,webp,avif,gif,JPG,JPEG,PNG}', { eager: true, import: 'default' });

const key = (path) => '/' + String(path || '').replace(/^\/+/, '');
export const local = (path) => files[key(path)] ?? null;

/** Готовый набор картинок: {src, srcset, width, height} или null, если файла нет. */
export async function picture(path, widths = [480, 800, 1200], quality = 76) {
  if (!path) return null;
  if (/^https?:/.test(path)) return { src: path, srcset: undefined };
  const meta = local(path);
  if (!meta) return null;
  const list = [...new Set(widths.filter((w) => w < meta.width).concat(Math.min(meta.width, Math.max(...widths))))];
  const out = await Promise.all(list.map((width) => getImage({ src: meta, width, format: 'webp', quality })));
  return {
    src: out.at(-1).src, width: meta.width, height: meta.height,
    srcset: out.map((o, i) => `${o.src} ${list[i]}w`).join(', '),
  };
}

/** Насколько осветлить или притушить чёрно-белую версию, чтобы все обложки были одного тона. */
export async function tone(path, target = 58) {
  const file = join(process.cwd(), key(path));
  if (!path || !existsSync(file)) return 1;
  const { channels } = await sharp(file).greyscale().stats();
  return +Math.min(2.4, Math.max(.55, target / Math.max(channels[0].mean, 8))).toFixed(2);
}

/** Крошечная размытая копия: из неё получается цветной отсвет на полу. */
export async function glow(path) {
  const file = join(process.cwd(), key(path));
  if (!path || !existsSync(file)) return '';
  const buf = await sharp(file).resize(12, 18, { fit: 'cover' }).modulate({ saturation: 1.25 }).webp({ quality: 60 }).toBuffer();
  return `data:image/webp;base64,${buf.toString('base64')}`;
}

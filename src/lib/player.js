import { ui, pick } from './i18n.js';
import { picture, thumb, local, tone } from './media.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Ромб из логотипа с треугольником внутри: на всём сайте он значит «включить». */
export const GEM = '<svg class="play" viewBox="0 0 82 134" aria-hidden="true"><path class="face" d="M41 0 82 67 41 134 0 67Z"/><path class="tri" d="M33 51 54 67 33 83Z"/></svg>';
export const playAttrs = (p, title) => ({ href: p.href, 'data-play': '', 'data-kind': p.kind, 'data-src': p.src, 'data-title': title || p.name, target: '_blank', rel: 'noopener' });
const attrs = (o) => Object.entries(o).map(([k, v]) => ` ${k}="${esc(v)}"`).join('');

/** Плеер как готовая разметка: до нажатия это картинка со ссылкой, чужой код загружается только после. */
export async function playerHtml(player, { lang, title = '', note = '', poster = '' } = {}) {
  if (!player) return '';
  const t = ui(lang), name = pick(title, lang);
  if (!player.src) return `<p><a class="more" href="${esc(player.href)}" target="_blank" rel="noopener"><span>${esc(name || `${t.openOn} ${player.name}`)}</span><i class="gem"></i></a></p>`;
  const a = attrs(playAttrs(player, name));
  if (player.audio) {
    return `<div class="sound" data-player><a class="track"${a} aria-expanded="false">${GEM}<span class="name display">${esc(name || t.play)}</span><span class="note">${esc(note || player.name)}</span></a><div class="box" data-slot hidden></div></div>`;
  }
  const path = local(poster) ? poster : await thumb(player), pic = await picture(path, [640, 1280, 1920], 72);
  const img = pic ? `<img src="${pic.src}" srcset="${pic.srcset}" sizes="(min-width: 80rem) 78rem, 100vw" alt="" loading="lazy" decoding="async" style="--tone:${await tone(path)}">` : '';
  return `<figure class="film${player.vertical ? ' tall' : ''}" data-player><a class="shot"${a}>${img}${GEM}<span class="vh">${esc(`${t.play} ${name || player.name}`)}</span></a><div class="slot" data-slot></div></figure>`;
}

import { parseFragment, serialize } from 'parse5';
import { embed } from './embed.js';
import { asset, glue, pick } from './i18n.js';
import { local, picture } from './media.js';
import { playerHtml } from './player.js';

/**
 * Текст из HTML-редактора админки → разметка страницы.
 * Незакрытые теги достраиваются как в браузере, поэтому кривой HTML не ломает остальную страницу.
 * Ссылка на видео или трек отдельной строкой и вставленный iframe становятся плеерами сайта,
 * картинки из админки сжимаются, цвета и шрифты, принесённые из Word, убираются.
 */
const DROP = new Set(['script', 'style', 'link', 'meta', 'base', 'title', 'object', 'embed', 'form', 'input', 'button', 'select', 'textarea', 'noscript', 'template']);
const attr = (n, k) => n.attrs?.find((a) => a.name === k)?.value;
const put = (n, k, v) => { const a = n.attrs.find((x) => x.name === k); if (v == null) n.attrs = n.attrs.filter((x) => x.name !== k); else if (a) a.value = String(v); else n.attrs.push({ name: k, value: String(v) }); };
const words = (n) => (n.nodeName === '#text' ? n.value : (n.childNodes || []).map(words).join(''));
const blank = (n) => n.nodeName === '#comment' || n.nodeName === 'br' || (n.nodeName === '#text' && !n.value.replace(/\u00a0/g, ' ').trim());
const parse = (html) => parseFragment(html).childNodes;
const URL_ONLY = /^(?:https?:\/\/|www\.)\S+$/i, URL_IN = /https?:\/\/[^\s<>«»"]+[^\s<>«»".,;:!?)]/gi;
const bare = (s) => s.trim().replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');

/** Плеер, если узел это «голая» ссылка на известный сервис или его iframe. */
function playable(n) {
  if (n.nodeName === 'iframe') return embed(attr(n, 'src'));
  if (n.nodeName === '#text' && URL_ONLY.test(n.value.trim())) return embed(n.value);
  if (n.nodeName === 'a' && attr(n, 'href') && bare(words(n)) && (bare(attr(n, 'href')).startsWith(bare(words(n)).replace(/[….]+$/, '')))) return embed(attr(n, 'href'));
  return null;
}
function frame(n) {
  const src = attr(n, 'src') || '', w = parseInt(attr(n, 'width'), 10), h = parseInt(attr(n, 'height'), 10);
  if (!/^(https?:)?\/\//.test(src)) return [];
  put(n, 'loading', 'lazy'); put(n, 'style', w > 0 && h > 0 ? `aspect-ratio:${w}/${h}` : h > 0 ? `aspect-ratio:auto;height:${h}px` : null);
  return [n];
}

export async function rich(value, lang, title = '') {
  const source = pick(value, lang);
  if (!source.trim()) return '';
  const root = parseFragment(source);

  const image = async (n) => {
    const path = (attr(n, 'src') || '').trim();
    if (!path) return [];
    if (/^(https?:|data:)/.test(path)) { put(n, 'loading', 'lazy'); return [n]; }
    const pic = local(path) && (await picture(path, [480, 960, 1600], 78));
    if (!pic) { console.warn(`[контент] картинка не найдена: ${path}`); return []; }
    n.attrs = [['src', pic.src], ['srcset', pic.srcset], ['sizes', '(min-width: 48rem) 42rem, 100vw'], ['width', pic.width], ['height', pic.height], ['alt', attr(n, 'alt') || ''], ['loading', 'lazy'], ['decoding', 'async']].map(([name, v]) => ({ name, value: String(v) }));
    return [n];
  };

  async function walk(node, quiet) {
    const out = [];
    for (const n of node.childNodes) out.push(...(await visit(n, quiet)));
    node.childNodes = out;
  }
  async function visit(n, quiet) {
    if (n.nodeName === '#comment' || DROP.has(n.nodeName)) return [];
    if (n.nodeName === '#text') {
      if (quiet) return [n];
      const parts = n.value.split(URL_IN), found = n.value.match(URL_IN) || [];
      if (!found.length) { n.value = glue(n.value); return [n]; }
      return parts.flatMap((p, i) => [...(p ? [{ ...n, value: glue(p) }] : []), ...(found[i] ? parse(`<a href="${found[i].replace(/&/g, '&amp;').replace(/"/g, '%22')}" target="_blank" rel="noopener">${found[i].replace(/&/g, '&amp;')}</a>`) : [])]);
    }
    if (n.nodeName === 'p' || n.nodeName === 'figure' || n.nodeName === 'div') {
      const kids = n.childNodes.filter((c) => !blank(c));
      if (!kids.length) return [];
      const players = kids.map(playable);
      if (players.every((p) => p?.src)) return parse((await Promise.all(players.map((p) => playerHtml(p, { lang, title: p.audio ? '' : title })))).join(''));
      if (n.nodeName === 'p' && kids.every((k) => k.nodeName === 'img')) return (await Promise.all(kids.map(image))).flat();
    }
    if (n.nodeName === 'iframe') { const p = playable(n); return p?.src ? parse(await playerHtml(p, { lang, title: p.audio ? '' : title })) : frame(n); }
    if (n.nodeName === 'img') return image(n);

    n.attrs = n.attrs.filter((a) => !/^on/i.test(a.name) && a.name !== 'bgcolor' && a.name !== 'color' && a.name !== 'face');
    const style = attr(n, 'style');
    if (style) put(n, 'style', style.split(';').filter((s) => s.trim() && !/^\s*(color|background[\w-]*|font[\w-]*|line-height|letter-spacing|position|z-index|margin-(left|right))\s*:/i.test(s)).join(';') || null);
    if (n.nodeName === 'h1') n.nodeName = n.tagName = 'h2';
    if (n.nodeName === 'pre') put(n, 'tabindex', 0); // длинный код прокручивается и с клавиатуры
    if (n.nodeName === 'a') {
      const href = (attr(n, 'href') || '').trim();
      if (/^(javascript|data|vbscript):/i.test(href)) put(n, 'href', null);
      else if (/^\/(?!\/)/.test(href)) put(n, 'href', asset(href));
      else if (/^https?:/i.test(href)) { put(n, 'target', '_blank'); put(n, 'rel', 'noopener'); }
    }
    if (n.nodeName === 'video' || n.nodeName === 'audio' || n.nodeName === 'source') {
      const src = attr(n, 'src'); if (/^\/(?!\/)/.test(src || '')) put(n, 'src', asset(src));
      if (n.nodeName !== 'source') { put(n, 'controls', ''); put(n, 'autoplay', null); put(n, 'preload', 'metadata'); }
    }
    await walk(n, quiet || n.nodeName === 'pre' || n.nodeName === 'code' || n.nodeName === 'a');
    if (n.nodeName === 'table') { const box = parse('<div class="scroll" tabindex="0"></div>')[0]; box.childNodes = [n]; return [box]; }
    return [n];
  }
  await walk(root, false);
  return serialize(root).trim();
}

import { KINDS, works, articles, articlesIn } from '../lib/content.js';
import { LANGS, link } from '../lib/i18n.js';

export function GET({ site }) {
  const list = LANGS.filter((l) => articlesIn(l).length);
  const pages = [
    ...['', 'projects/', ...Object.values(KINDS).map((k) => `projects/${k}/`), 'game/', 'about/', ...works.map((w) => `projects/${w.slug}/`)].map((path) => [path, LANGS]),
    ...(list.length ? [['articles/', list]] : []), ...articles.map((a) => [`articles/${a.slug}/`, a.langs]),
  ];
  const url = (l, path) => new URL(link(l, path), site).href;
  const rows = pages.flatMap(([path, langs]) => langs.map((l) => `<url><loc>${url(l, path)}</loc>${langs.length > 1 ? langs.map((x) => `<xhtml:link rel="alternate" hreflang="${x}" href="${url(x, path)}"/>`).join('') : ''}</url>`));
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${rows.join('\n')}\n</urlset>\n`, { headers: { 'Content-Type': 'application/xml' } });
}

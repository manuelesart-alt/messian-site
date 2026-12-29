import { embed } from './embed.js';
import { LANGS, pick } from './i18n.js';
import { slugify } from './slug.js';

// Всё, что пишет админка, приходит сюда текстом. Одна испорченная запись пропускается, а сайт собирается дальше.
const raw = import.meta.glob('../content/**/*.json', { eager: true, query: '?raw', import: 'default' });

function parse(path) {
  try {
    const value = JSON.parse(raw[path]);
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch { /* ниже */ }
  console.warn(`[контент] запись пропущена, файл не читается: ${path}`);
  return null;
}
const file = (name) => parse(`../content/${name}.json`) ?? {};
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);

function folder(name, taken = []) {
  const used = new Set(taken);
  return Object.keys(raw).filter((p) => p.startsWith(`../content/${name}/`)).sort().flatMap((path) => {
    const data = parse(path);
    if (!data || data.draft === true) return [];
    const id = path.split('/').pop().replace(/\.json$/, '').normalize('NFC'), base = slugify(id) || 'page';
    let slug = base; for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
    used.add(slug);
    return [{ ...data, id, slug, title: pick(data.title, 'ru') ? data.title : id }];
  });
}
const place = (x) => (x.order === '' || x.order == null || Number.isNaN(Number(x.order)) ? 999 : Number(x.order));
const byOrder = (a, b) => place(a) - place(b) || a.slug.localeCompare(b.slug);

/** Есть ли на этом языке текст: пустой абзац не считается, картинка или видео считаются. */
export const filled = (value, lang) => {
  const s = typeof value === 'object' && value ? value[lang] : value;
  return /<(img|iframe|video|audio)\b/i.test(s || '') || Boolean(String(s || '').replace(/<[^>]*>|&nbsp;/g, '').trim());
};

const main = file('site');
export const site = { ...main, email: String(main.email || '').trim(), services: list(main.services), socials: list(main.socials).filter((s) => s.url) };
export const about = file('pages/about');
const play = file('pages/game');
export const game = {
  ...play, scenes: list(play.scenes).filter((s) => pick(s.text, 'ru')), facts: list(play.facts),
  demos: list(play.demos).map((d) => ({ ...d, player: embed(d.file || d.url) })).filter((d) => d.player),
};

export const KINDS = { film: 'film', game: 'games', music: 'music' };
export const works = folder('works', Object.values(KINDS)).sort(byOrder).map((w) => {
  const player = embed(w.video);
  return { ...w, kind: KINDS[w.kind] ? w.kind : 'film', player: player && { ...player, vertical: w.vertical === true || player.vertical } };
});
/** Работа под первым экраном: выбранная в админке, иначе первая музыкальная с плеером. */
export const feature = works.find((w) => w.id === site.feature || w.slug === site.feature)
  ?? works.find((w) => w.kind === 'music' && w.player) ?? works.find((w) => w.player) ?? null;

export const tracks = folder('tracks').map((t) => ({ ...t, player: embed(t.file || t.url) })).filter((t) => t.player).sort(byOrder);

// Статья есть на том языке, на котором заполнены заголовок и текст
export const articles = folder('articles')
  .map((a) => ({ ...a, langs: LANGS.filter((l) => (typeof a.title === 'string' || filled(a.title, l)) && filled(a.body, l)) }))
  .filter((a) => a.langs.length).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || a.slug.localeCompare(b.slug));
export const articlesIn = (lang) => articles.filter((a) => a.langs.includes(lang));

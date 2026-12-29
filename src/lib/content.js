import site from '../content/site.json';
import about from '../content/pages/about.json';
import game from '../content/pages/game.json';
import { embed } from './embed.js';

const slug = (path) => path.split('/').pop().replace(/\.json$/, '');
const load = (files) => Object.entries(files).map(([path, data]) => ({ slug: slug(path), ...data }));
const byOrder = (a, b) => (Number(a.order) || 999) - (Number(b.order) || 999) || a.slug.localeCompare(b.slug);

export { site, about, game };

export const works = load(import.meta.glob('../content/works/*.json', { eager: true, import: 'default' }))
  .filter((w) => !w.draft).sort(byOrder).map((w) => ({ ...w, player: embed(w.video) }));

export const tracks = load(import.meta.glob('../content/tracks/*.json', { eager: true, import: 'default' }))
  .filter((t) => !t.draft && t.url).sort(byOrder).map((t) => ({ ...t, player: embed(t.url) }));

export const articles = load(import.meta.glob('../content/articles/*.json', { eager: true, import: 'default' }))
  .filter((a) => !a.draft).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

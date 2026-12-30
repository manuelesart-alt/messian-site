/**
 * Проверка админки. Правим записи так же, как их сохраняет Pages CMS, собираем копию сайта
 * и ищем каждую правку на готовых страницах. Поля берутся из .pages.yml, поэтому новое поле,
 * которое сайт не показывает, сразу провалит проверку. Запуск: npm test
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as html } from 'parse5';
import sharp from 'sharp';
import YAML from 'yaml';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), LANGS = ['ru', 'en'], BASE = '/messian-site/';
const config = YAML.parse(await readFile(join(ROOT, '.pages.yml'), 'utf8'));
const sections = config.content.flatMap((c) => c.items ?? [c]);
const lead = JSON.parse(await readFile(join(ROOT, 'src/content/site.json'), 'utf8')).feature;
const section = (name) => sections.find((c) => c.name === name);
const temp = await mkdtemp(join(tmpdir(), 'messian-'));
after(() => rm(temp, { recursive: true, force: true }));

/* ---------- копия сайта ---------- */
let count = 0;
async function site(edit) {
  const dir = join(temp, String(++count));
  await mkdir(dir);
  for (const name of ['src', 'public', 'astro.config.mjs', 'package.json']) await cp(join(ROOT, name), join(dir, name), { recursive: true });
  await mkdir(join(dir, 'node_modules')); // свои временные папки, чтобы сборки не мешали друг другу
  for (const name of await readdir(join(ROOT, 'node_modules'))) if (!/^\.(astro|vite|cache)$/.test(name)) await symlink(join(ROOT, 'node_modules', name), join(dir, 'node_modules', name));
  const work = {
    dir, read: async (path) => JSON.parse(await readFile(join(dir, path), 'utf8')),
    write: async (path, data) => { await mkdir(join(dir, path, '..'), { recursive: true }); await writeFile(join(dir, path), typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data, null, 2)); },
    list: async (path) => (await readdir(join(dir, path))).filter((f) => f.endsWith('.json')),
    drop: (path) => rm(join(dir, path), { recursive: true }),
  };
  await edit(work);
  const log = await new Promise((done, fail) => execFile(process.execPath, [join(ROOT, 'node_modules/.bin/astro'), 'build'], { cwd: dir, env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', SITE_BASE: BASE, SITE_ORIGIN: 'https://example.com' }, maxBuffer: 1e8 },
    (error, out, err) => (error ? fail(new Error(`сайт не собрался\n${out.slice(-2500)}\n${err.slice(-2500)}`)) : done(out + err))));
  const pages = new Map();
  for (const f of await readdir(join(dir, 'dist'), { recursive: true })) {
    if (!f.endsWith('.html')) continue;
    const path = f.replaceAll('\\', '/').replace(/index\.html$/, ''), code = await readFile(join(dir, 'dist', f), 'utf8');
    pages.set(path, { path, code, doc: html(code), lang: path.startsWith('en/') ? 'en' : 'ru' });
  }
  for (const p of pages.values()) p.text = text(p.doc);
  return { pages, log, dir, page: (path) => pages.get(path) ?? assert.fail(`нет страницы /${path}`), has: (path) => pages.has(path) };
}

/* ---------- разбор страниц ---------- */
const attr = (n, k) => n.attrs?.find((a) => a.name === k)?.value;
function* nodes(n) { yield n; for (const c of n.childNodes ?? []) yield* nodes(c); }
const clean = (s) => s.replace(/[\u00a0\s]+/g, ' ').trim();
function text(n) { let s = ''; for (const x of nodes(n)) if (x.nodeName === '#text' && !['script', 'style'].includes(x.parentNode.nodeName)) s += x.value; else if (x.nodeName === 'br') s += ' '; return clean(s); }
const all = (page, name, test = () => true) => [...nodes(page.doc)].filter((n) => n.nodeName === name && test(n));
const cls = (n, c) => (attr(n, 'class') || '').split(/\s+/).includes(c);
const main = (page) => { const m = all(page, 'main')[0]; return { doc: m, text: text(m) }; };
const links = (page) => all({ doc: main(page).doc }, 'a').map((a) => attr(a, 'href'));
const sources = (page) => [...nodes(page.doc)].map((n) => attr(n, 'data-src') || (n.nodeName === 'iframe' && attr(n, 'src'))).filter(Boolean);

/* ---------- правка по описанию поля ---------- */
let mark = 0;
const hex = () => Array.from({ length: 24 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
const isHtml = (f) => f.type === 'rich-text' || f.component === 'html';
async function change(work, fields, value, at, log) {
  const out = structuredClone(value ?? {});
  for (const f of fields) {
    const where = `${at}.${f.name}`, n = ++mark, note = (kind, v) => log.push({ where, kind, v });
    const both = (make) => { const v = Object.fromEntries(LANGS.map((l) => [l, make(l)])); return v; };
    if (f.type === 'object') { out[f.name] = await Promise.all([...(out[f.name] ?? []), {}].map((item, i) => change(work, f.fields, item, `${where}[${i}]`, log))); continue; }
    if (f.type === 'image' || f.type === 'file') {
      const audio = f.options.media === 'audio', name = `${hex()}.${audio ? 'mp3' : 'jpg'}`, media = config.media.find((m) => m.name === f.options.media);
      await work.write(`${media.input}/${name}`, audio ? Buffer.from('ID3') : await sharp({ create: { width: 900, height: 1400, channels: 3, background: { r: (n * 67) % 256, g: (n * 29) % 256, b: 90 } } }).jpeg().toBuffer());
      out[f.name] = `${media.output}/${name}`;
      if (f.name !== 'wide' || at === `${lead}.json`) note(audio ? 'audio' : 'image', name.split('.')[0]); // широкая картинка видна только у главной работы
      continue;
    }
    if (['boolean', 'select', 'number', 'reference'].includes(f.type)) continue; // у них своя проверка ниже
    if (f.type === 'date') { out[f.name] = `20${10 + (n % 15)}-03-07`; note('date', out[f.name]); continue; }
    if (f.name === 'video' || f.name === 'url') { const id = `id${String(n).padStart(9, '0')}`; out[f.name] = at.includes('socials') ? `https://example.org/${id}` : `https://youtu.be/${id}`; note('link', id); continue; }
    if (isHtml(f)) { out[f.name] = both((l) => { note(l, `Метка${n}${l}`); return `<h2>Раздел</h2><p>Метка${n}${l} и <strong>жирный</strong></p>`; }); continue; }
    if (f.localized) { out[f.name] = both((l) => { note(l, `Метка${n}${l}`); if (f.type === 'text') note(l, `Строка${n}${l}`); return f.type === 'text' ? `Метка${n}${l}\nСтрока${n}${l}` : `Метка${n}${l}`; }); continue; }
    out[f.name] = f.name === 'email' ? `metka${n}@example.com` : `Метка${n}`; note('any', out[f.name]);
  }
  return out;
}
function find(result, { where, kind, v }) {
  const pages = [...result.pages.values()], seen = pages.filter((p) => (LANGS.includes(kind) || kind === 'any' ? p.text.includes(v) : kind === 'date' ? p.code.includes(`datetime="${v}"`) : p.code.includes(v)));
  assert.ok(seen.length, `${where}: правки «${v}» нет ни на одной странице`);
  if (LANGS.includes(kind)) assert.deepEqual(seen.filter((p) => p.lang !== kind).map((p) => p.path), [], `${where}: «${v}» попало на страницу другого языка`);
  else for (const l of LANGS) assert.ok(seen.some((p) => p.lang === l), `${where}: «${v}» есть не на всех языках`);
}

const YT = 'https://www.youtube.com/watch?v=abcdefghijk', DRIVE = 'https://drive.google.com/file/d/1abcdefghijklmnop/view?usp=sharing', SC = 'https://soundcloud.com/messian_art/indigo';
const article = (title, body, more = {}) => ({ title: { ru: title, en: title }, date: '2026-12-01', summary: { ru: '', en: '' }, body: { ru: body, en: body }, ...more });

test('админка', { concurrency: 4 }, async (t) => {
  await Promise.all([
    t.test('каждое поле каждой записи появляется на сайте', async () => {
      const log = [];
      const r = await site(async (w) => {
        await w.write('src/content/articles/первая-статья.json', article('Первая', '<p>Текст</p>'));
        for (const c of sections) {
          const files = c.type === 'file' ? [c.path] : (await w.list(c.path)).map((f) => `${c.path}/${f}`);
          for (const f of files) {
            const now = await change(w, c.fields, await w.read(f), f.split('/').pop(), log);
            // ссылка и файл в одной записи: файл главнее, поэтому половину проверяем со ссылкой
            const one = (x, i) => { if (x.url && x.file) { const lost = i % 2 ? 'url' : 'file', gone = x[lost].match(/([\w-]+)(\.\w+)?$/)[1]; x[lost] = ''; log.splice(log.findIndex((e) => e.v === gone), 1); } };
            if (c.name === 'tracks') one(now, files.indexOf(f)); (now.demos ?? []).push(structuredClone((now.demos ?? [])[0] ?? {})); (now.demos ?? []).forEach((d, i) => { if (i === 0) one(d, 0); });
            if (now.demos?.length) { now.demos[1].url = 'https://youtu.be/seconddemo1'; now.demos[1].file = ''; }
            await w.write(f, now);
          }
        }
      });
      assert.ok(log.length > 150, `проверено всего ${log.length} правок`);
      for (const edit of log) find(r, edit);
      const names = new Set(log.map((e) => e.where.replace(/^[^.[]+\./, '').replace(/\[\d+\]/g, '')));
      t.diagnostic(`правок: ${log.length}, разных полей: ${names.size}, страниц: ${r.pages.size}`);
    }),

    t.test('раздел, порядок, «на главной», вертикальное видео, черновик, главная работа', async () => {
      const r = await site(async (w) => {
        const set = async (id, data) => w.write(`src/content/works/${id}.json`, { ...(await w.read(`src/content/works/${id}.json`)), ...data });
        await set('stray', { kind: 'film', order: 0, vertical: false }); await set('marie', { order: 1, home: true, vertical: true });
        await set('argent-dawn', { order: 90 }); await set('el-topo', { home: false }); await set('ill-see-you-there', { draft: true });
        await w.write('src/content/site.json', { ...(await w.read('src/content/site.json')), feature: 'at-the-mill' });
        await w.write('src/content/tracks/indigo.json', { ...(await w.read('src/content/tracks/indigo.json')), order: 0 });
      });
      for (const l of LANGS) {
        const at = l === 'en' ? 'en/' : '', url = (s) => `${BASE}${at}projects/${s}/`, home = links(r.page(at)), list = links(r.page(`${at}projects/`)).filter((h) => /projects\/[\w-]+\/$/.test(h) && !/(film|games|music)\/$/.test(h));
        assert.deepEqual(list.slice(0, 2), [url('stray'), url('marie')]); assert.equal(list.at(-1), url('argent-dawn'));
        assert.ok(links(r.page(`${at}projects/film/`)).includes(url('stray'))); assert.ok(!links(r.page(`${at}projects/games/`)).includes(url('stray')));
        assert.ok(home.includes(url('marie')) && !home.includes(url('el-topo')));
        assert.ok(!r.has(`${at}projects/ill-see-you-there/`) && ![...r.pages.values()].some((p) => p.code.includes('ill-see-you-there')), 'черновик виден');
        const tall = (s) => all(r.page(`${at}projects/${s}/`), 'div', (n) => cls(n, 'stage') && cls(n, 'tall')).length;
        assert.equal(tall('marie'), 1); assert.equal(tall('stray'), 0);
        const first = all(r.page(at), 'section', (n) => attr(n, 'id') === 'feature')[0];
        assert.match(text(first), l === 'ru' ? /На мельнице/ : /At the Mill/);
        assert.ok(r.page(`${at}projects/music/`).text.indexOf('Indigo') < r.page(`${at}projects/music/`).text.indexOf('We Are'));
      }
    }),

    t.test('новые работа, трек и статья, русские названия, одинаковые имена', async () => {
      const r = await site(async (w) => {
        await w.write('src/content/works/лёд-и-пламя.json', { title: { ru: 'Лёд и пламя', en: '' }, kind: 'film', video: YT, order: 50 });
        await w.write('src/content/works/music.json', { title: { ru: 'Music', en: 'Music' }, kind: 'music', video: SC });
        await w.write('src/content/tracks/новый-трек.json', { title: 'Новый "трек" & <другое>', url: SC, order: 50 });
        await w.write('src/content/articles/kak-eto-sdelano.json', article('Как это сделано', '<p>Русский текст</p>', { title: { ru: 'Как это сделано', en: '' }, body: { ru: '<p>Русский текст</p>', en: '' } }));
      });
      assert.match(r.page('projects/').text, /Лёд и пламя/); assert.match(r.page('en/projects/').text, /Лёд и пламя/);
      assert.ok(sources(r.page('projects/led-i-plamya/'))[0].startsWith('https://www.youtube-nocookie.com/embed/abcdefghijk'));
      assert.match(r.page('projects/music-2/').text, /Music/); assert.match(main(r.page('projects/music/')).text, /^Проекты/);
      assert.ok(r.page('projects/music/').text.includes('Новый "трек" & <другое>'));
      // статья только на русском: раздел есть в русском меню и отсутствует в английском
      assert.match(r.page('articles/kak-eto-sdelano/').text, /Русский текст/); assert.ok(!r.has('en/articles/') && !r.has('en/articles/kak-eto-sdelano/'));
      const nav = (p) => all(p, 'header').map(text).join();
      assert.match(nav(r.page('')), /Статьи/); assert.doesNotMatch(nav(r.page('en/')), /Articles/);
    }),

    t.test('ссылки и вставки в тексте превращаются в плееры, лишнее убирается', async () => {
      const body = `<h1>Глава</h1><p>${YT}</p><p><a href="${DRIVE}">${DRIVE}</a></p><p><a href="${SC}">${SC}</a></p><iframe src="https://www.youtube-nocookie.com/embed/zyxwvutsrqp" title="YouTube"></iframe>
        <iframe width="100%" height="166" src="https://w.soundcloud.com/player/?url=https%3A//api.soundcloud.com/tracks/503050128&color=%23ff5500"></iframe>
        <p>Обычная <a href="https://example.org/a?b=1&c=2">ссылка</a> и адрес https://example.org/page. Конец</p><p><a href="/projects/stray/">Stray</a></p>
        <p><img src="/src/media/stray.jpg" alt="Кот"></p><p style="color: rgb(0,0,0); text-align: center">По центру</p><table><tbody><tr><td>Ячейка</td></tr></tbody></table>
        <ul><li><p>Пункт</p></li></ul><script>alert(1)</script><p onclick="alert(2)">Клик</p><p><img src="/src/media/net-takoy.jpg"></p><p>Незакрытый <strong>тег`;
      const r = await site((w) => w.write('src/content/articles/proba.json', article('Проба', body)));
      for (const p of [r.page('articles/proba/'), r.page('en/articles/proba/')]) {
        const s = sources(p);
        for (const x of ['/embed/abcdefghijk', '/embed/zyxwvutsrqp', '1abcdefghijklmnop/preview', 'messian_art%2Findigo', 'tracks/503050128']) assert.ok(s.some((v) => v.includes(x)), `нет плеера ${x}`);
        assert.equal(s.length, 5); assert.equal(all(p, 'h1').length, 1); assert.ok(all(p, 'h2', (n) => text(n) === 'Глава').length);
        assert.ok(all(p, 'img', (n) => attr(n, 'alt') === 'Кот' && /\/a\/stray\..*webp/.test(attr(n, 'src'))).length); assert.ok(!p.code.includes('net-takoy'));
        assert.ok(all(p, 'a', (n) => attr(n, 'href') === `${BASE}projects/stray/`).length); assert.ok(all(p, 'a', (n) => attr(n, 'href') === 'https://example.org/page').length);
        assert.ok(all(p, 'a', (n) => attr(n, 'href') === 'https://example.org/a?b=1&c=2').length);
        assert.ok(!/alert\(|rgb\(0,0,0\)|onclick/.test(p.code)); assert.match(p.code, /text-align: ?center/); assert.match(p.text, /Ячейка.*Пункт.*Клик.*Незакрытый тег/);
      }
    }),

    t.test('пустые поля не ломают страницы', async () => {
      const r = await site(async (w) => {
        for (const c of sections) for (const f of c.type === 'file' ? [c.path] : (await w.list(c.path)).map((x) => `${c.path}/${x}`)) {
          const now = await w.read(f), n = f.length % 3;
          for (const x of c.fields) { if (['title', 'kind'].includes(x.name) && c.type !== 'file') continue; now[x.name] = [x.type === 'object' ? [] : x.localized || x.component ? { ru: '', en: '' } : '', null, undefined][n]; }
          await w.write(f, now);
        }
        await w.write('src/content/works/pusto.json', { title: { ru: '', en: '' }, kind: '' }); await w.write('src/content/articles/pusto.json', article('Без текста', '<p></p>'));
      });
      for (const p of r.pages.values()) { assert.doesNotMatch(p.code, /undefined|\[object|NaN|>null</, `/${p.path}`); assert.ok(all(p, 'h1').length === 1, `/${p.path}: нет заголовка`); assert.ok(!all(p, 'img', (n) => !attr(n, 'src')).length); }
      assert.ok(!r.has('articles/'), 'пустая статья не должна открывать раздел'); assert.match(r.page('projects/').text, /pusto/);
    }),

    t.test('испорченный файл и удалённые записи не роняют сайт', async () => {
      const broken = await site(async (w) => { await w.write('src/content/works/stray.json', '{ "title": '); await w.write('src/content/works/list.json', '[]'); await w.write('src/content/pages/about.json', ''); await w.drop('src/content/works/argent-dawn.json'); });
      assert.ok(!broken.has('projects/stray/') && broken.has('projects/el-topo/')); assert.match(broken.log, /запись пропущена.*stray/); assert.ok(broken.has('about/'));
      const empty = await site(async (w) => { for (const d of ['works', 'tracks']) for (const f of await w.list(`src/content/${d}`)) await w.drop(`src/content/${d}/${f}`); await w.write('src/content/site.json', {}); });
      for (const p of ['', 'en/', 'projects/', 'projects/film/', 'projects/music/', 'game/']) assert.equal(all(empty.page(p), 'h1').length, 1, p);
    }),

    t.test('загруженные картинки: снимок с телефона, прозрачный PNG, огромный размер', async () => {
      const [turned, clear, huge] = [hex(), hex(), hex()];
      const r = await site(async (w) => {
        await w.write(`src/media/${turned}.JPG`, await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#456' } }).withMetadata({ orientation: 6 }).jpeg().toBuffer());
        await w.write(`src/media/${clear}.png`, await sharp({ create: { width: 500, height: 700, channels: 4, background: { r: 200, g: 0, b: 0, alpha: 0.4 } } }).png().toBuffer());
        await w.write(`src/media/${huge}.jpeg`, await sharp({ create: { width: 8000, height: 5000, channels: 3, background: '#864' } }).jpeg().toBuffer());
        await w.write('src/content/articles/foto.json', article('Фото', `<p>Текст</p><p><img src="/src/media/${turned}.JPG" alt="1"></p><p><img src="/src/media/${clear}.png" alt="2"></p>`, { cover: `/src/media/${huge}.jpeg` }));
      });
      const p = r.page('articles/foto/'), file = async (alt) => sharp(join(r.dir, 'dist', attr(all(p, 'img', (n) => attr(n, 'alt') === alt)[0], 'src').replace(BASE, ''))).metadata();
      const phone = await file('1'), img = all(p, 'img', (n) => attr(n, 'alt') === '1')[0];
      assert.ok(phone.height > phone.width, 'снимок с телефона лежит на боку'); assert.ok(+attr(img, 'height') > +attr(img, 'width'), 'место под снимок не той формы');
      assert.ok((await file('2')).hasAlpha); const cover = all(p, 'img', (n) => cls(n, 'cover'))[0], big = await sharp(join(r.dir, 'dist', attr(cover, 'src').replace(BASE, ''))).metadata();
      assert.ok(big.width <= 2000);
    }),

    t.test('внутренние ссылки, картинки и файлы ведут на существующее', async () => {
      const r = await site((w) => w.write('src/content/articles/proba.json', article('Проба', '<p>Текст</p>')));
      let n = 0;
      for (const p of r.pages.values()) for (const x of nodes(p.doc)) for (const k of ['href', 'src', 'srcset', 'data-src', 'poster']) {
        for (const v of (attr(x, k) || '').split(k === 'srcset' ? /,\s+/ : /$^/)) {
          const url = v.trim().split(' ')[0]; if (!url || !/^\/(?!\/)/.test(url)) continue;
          assert.ok(url.startsWith(BASE), `/${p.path}: ${url} без адреса сайта`);
          const [path, hash] = url.slice(BASE.length).split('#'), f = join(r.dir, 'dist', decodeURI(path.split('?')[0]), !path || path.endsWith('/') ? 'index.html' : '');
          assert.ok(existsSync(f), `/${p.path}: нет ${url}`); n++;
          if (hash) assert.ok([...nodes(r.page(path).doc)].some((y) => attr(y, 'id') === hash), `/${p.path}: нет места #${hash}`);
        }
      }
      const map = await readFile(join(r.dir, 'dist/sitemap.xml'), 'utf8');
      for (const [, u] of map.matchAll(/<loc>https:\/\/example\.com\/messian-site\/(.*?)<\/loc>/g)) assert.ok(r.has(u), `в карте сайта лишнее: ${u}`);
      t.diagnostic(`ссылок и файлов проверено: ${n}`);
    }),
  ]);
});

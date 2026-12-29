export const LANGS = ['ru', 'en'];

const UI = {
  ru: {
    work: 'Проекты', about: 'Обо мне', contact: 'Контакты', articles: 'Статьи', home: 'На главную', skip: 'К содержанию',
    listen: 'Слушать Argent Dawn', write: 'Написать', play: 'Включить', selected: 'Избранные работы', all: 'Все проекты',
    games: 'Игры', films: 'Кино', music: 'Музыка', everything: 'Все', myGame: 'Моя игра', gameOpen: 'Смотреть проект',
    services: 'Чем занимаюсь', aboutMore: 'Подробнее обо мне', scroll: 'Листайте', heroes: 'Герои', demos: 'Музыка из игры',
    knight: 'Рыцарь', guide: 'Проводница', role: 'Роль', year: 'Год', openOn: 'Открыть на', menu: 'Разделы', email: 'Почта',
    otherLang: 'English', notFound: 'Такой страницы нет',
  },
  en: {
    work: 'Work', about: 'About', contact: 'Contact', articles: 'Articles', home: 'Home', skip: 'Skip to content',
    listen: 'Listen to Argent Dawn', write: 'Write to me', play: 'Play', selected: 'Selected work', all: 'All work',
    games: 'Games', films: 'Film', music: 'Music', everything: 'All', myGame: 'My game', gameOpen: 'See the project',
    services: 'What I do', aboutMore: 'More about me', scroll: 'Scroll', heroes: 'Characters', demos: 'Music from the game',
    knight: 'The knight', guide: 'The guide', role: 'Role', year: 'Year', openOn: 'Open on', menu: 'Sections', email: 'Email',
    otherLang: 'Русский', notFound: 'There is no such page',
  },
};

export const ui = (lang) => UI[lang] ?? UI.ru;

/** Значение на нужном языке. Нет перевода: берём русский, нет русского: любой заполненный. */
export function pick(value, lang) {
  if (value == null) return '';
  if (typeof value !== 'object') return String(value);
  return value[lang] || value.ru || value.en || '';
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const SHORT = '(^|[\\s\\u00a0(«„"])(?!(?:же|ли|бы|ль|б|ж)[\\s])([а-яёa-z]{1,2})\\s+(?=\\S)';

/** Текст с аккуратными переносами: предлоги не висят в конце строки, «саунд-дизайн» не рвётся. */
export function typo(value, lang) {
  const glue = (s) => s.replace(new RegExp(SHORT, 'giu'), '$1$2\u00a0');
  return glue(glue(esc(pick(value, lang))))
    .replace(/\s+(же|ли|бы)(?=[\s,.;:!?]|$)/gu, '\u00a0$1')
    .replace(/([А-ЯЁA-Z]\.)\s+(?=[А-ЯЁA-Z])/gu, '$1\u00a0').replace(/\s+([—–])/g, '\u00a0$1')
    .replace(/[\p{L}\d]+(?:-[\p{L}\d]+)+[,.;:]?/gu, '<span class="nb">$&</span>');
}

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Адрес внутри сайта с учётом языка: link('en', 'work/') → /messian-site/en/work/ */
export const link = (lang, path = '') => `${BASE}/${lang === 'en' ? 'en/' : ''}${path}`;
export const asset = (path) => `${BASE}/${path.replace(/^\//, '')}`;

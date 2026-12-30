export const LANGS = ['ru', 'en'];

const UI = {
  ru: {
    work: 'Проекты', about: 'Обо мне', contact: 'Контакты', articles: 'Статьи', home: 'На главную', skip: 'К содержанию',
    listen: 'Слушать', watch: 'Смотреть', write: 'Написать', play: 'Включить', selected: 'Избранные работы', all: 'Все проекты',
    games: 'Игры', films: 'Кино', music: 'Музыка', everything: 'Все', myGame: 'Моя игра', gameOpen: 'Смотреть проект',
    services: 'Чем занимаюсь', aboutMore: 'Подробнее обо мне', scroll: 'Листайте', heroes: 'Герои', demos: 'Музыка из игры',
    knight: 'Рыцарь', guide: 'Проводница', further: 'Дальше', role: 'Роль', year: 'Год', openOn: 'Открыть на', menu: 'Разделы', email: 'Почта',
    next: 'Следующая работа', open: 'Открыть', read: 'Читать', allArticles: 'Все статьи', game: 'Игра', film: 'Кино', lost: 'Свет здесь не горит. Возможно, ссылка устарела.',
    otherLang: 'English', notFound: 'Такой страницы нет',
  },
  en: {
    work: 'Work', about: 'About', contact: 'Contact', articles: 'Articles', home: 'Home', skip: 'Skip to content',
    listen: 'Listen to', watch: 'Watch', write: 'Write to me', play: 'Play', selected: 'Selected work', all: 'All work',
    games: 'Games', films: 'Film', music: 'Music', everything: 'All', myGame: 'My game', gameOpen: 'See the project',
    services: 'What I do', aboutMore: 'More about me', scroll: 'Scroll', heroes: 'Characters', demos: 'Music from the game',
    knight: 'The knight', guide: 'The guide', further: 'Next', role: 'Role', year: 'Year', openOn: 'Open on', menu: 'Sections', email: 'Email',
    next: 'Next work', open: 'Open', read: 'Read', allArticles: 'All articles', game: 'Game', film: 'Film', lost: 'The light is off here. The link may be out of date.',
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

/** Неразрывные пробелы: предлоги не висят в конце строки, инициалы не отрываются от фамилии. */
export function glue(text) {
  const once = (s) => s.replace(new RegExp(SHORT, 'giu'), '$1$2\u00a0');
  return once(once(text)).replace(/\s+(же|ли|бы)(?=[\s,.;:!?]|$)/gu, '\u00a0$1')
    .replace(/([А-ЯЁA-Z]\.)\s+(?=[А-ЯЁA-Z])/gu, '$1\u00a0').replace(/\s+([—–])/g, '\u00a0$1');
}

/** Текст для разметки: экранирован, с аккуратными переносами. «Саунд-дизайн» не рвётся, слова длиннее переносятся по дефису. */
export function typo(value, lang) {
  return glue(esc(pick(value, lang)).trim()).replace(/\n+/g, '<br>')
    .replace(/[\p{L}\d]+(?:-[\p{L}\d]+)+[,.;:]?/gu, (word) => (word.length > 18 ? word : `<span class="nb">${word}</span>`));
}

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Адрес внутри сайта с учётом языка: link('en', 'work/') → /messian-site/en/work/ */
export const link = (lang, path = '') => `${BASE}/${lang === 'en' ? 'en/' : ''}${path}`;
export const asset = (path) => `${BASE}/${path.replace(/^\//, '')}`;

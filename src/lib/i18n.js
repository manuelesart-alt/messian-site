export const LANGS = ['ru', 'en'];

const UI = {
  ru: {
    work: 'Проекты', about: 'Обо мне', contact: 'Контакты', articles: 'Статьи', home: 'На главную', skip: 'К содержанию',
    listen: 'Слушать Argent Dawn', write: 'Написать', play: 'Включить', selected: 'Избранные работы', all: 'Все проекты',
    games: 'Игры', films: 'Кино', music: 'Музыка', everything: 'Все', myGame: 'Моя игра', gameOpen: 'Зайти в игру',
    services: 'Чем занимаюсь', aboutMore: 'Подробнее обо мне', scroll: 'Листайте', heroes: 'Герои', demos: 'Музыка из игры',
    knight: 'Рыцарь', guide: 'Проводница', role: 'Роль', year: 'Год', openOn: 'Открыть на', menu: 'Разделы', email: 'Почта',
    otherLang: 'English', notFound: 'Такой страницы нет',
  },
  en: {
    work: 'Work', about: 'About', contact: 'Contact', articles: 'Articles', home: 'Home', skip: 'Skip to content',
    listen: 'Listen to Argent Dawn', write: 'Write to me', play: 'Play', selected: 'Selected work', all: 'All work',
    games: 'Games', films: 'Film', music: 'Music', everything: 'All', myGame: 'My game', gameOpen: 'Step inside',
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

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Адрес внутри сайта с учётом языка: link('en', 'work/') → /messian-site/en/work/ */
export const link = (lang, path = '') => `${BASE}/${lang === 'en' ? 'en/' : ''}${path}`;
export const asset = (path) => `${BASE}/${path.replace(/^\//, '')}`;

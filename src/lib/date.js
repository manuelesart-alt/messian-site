/** «2026-12-29» → «29 декабря 2026» / «29 December 2026»; непонятная дата просто не показывается. */
export function day(value, lang) {
  const d = new Date(`${String(value || '').slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d).replace(/\s?г\.$/, '');
}
export const iso = (value) => (day(value, 'en') ? String(value).slice(0, 10) : undefined);

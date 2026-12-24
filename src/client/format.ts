import { SLOT_MINUTES } from '../shared/schedule.ts';

const format = (date: Date, timeZone: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('ru-RU', { timeZone, ...options }).format(date);

/** «10:00» в часовом поясе админа, где бы ни находился клиент. */
export const formatTime = (moment: string | Date, timeZone: string) =>
  format(new Date(moment), timeZone, { hour: '2-digit', minute: '2-digit' });

/** «10:00–11:00» */
export function formatSlot(startsAt: string, timeZone: string) {
  const endsAt = new Date(Date.parse(startsAt) + SLOT_MINUTES * 60_000);
  return `${formatTime(startsAt, timeZone)}–${formatTime(endsAt, timeZone)}`;
}

/** «четверг, 24 декабря» */
export const formatDay = (moment: string, timeZone: string) =>
  format(new Date(moment), timeZone, { weekday: 'long', day: 'numeric', month: 'long' });

/** «24 декабря в 13:04:32» */
export const formatMoment = (moment: string, timeZone: string) =>
  format(new Date(moment), timeZone, {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

/** Части даты для ячейки календаря: «чт», «24», «дек». */
export function dateParts(moment: string, timeZone: string) {
  const date = new Date(moment);
  return {
    weekday: format(date, timeZone, { weekday: 'short' }),
    day: format(date, timeZone, { day: 'numeric' }),
    month: format(date, timeZone, { month: 'short' }).replace('.', ''),
  };
}

const plural = new Intl.PluralRules('ru-RU');
export function formatPlaces(places: number) {
  const words = { one: 'место', few: 'места', many: 'мест' } as Record<string, string>;
  return `${places} ${words[plural.select(places)] ?? 'мест'}`;
}

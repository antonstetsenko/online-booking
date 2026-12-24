import { expect, it } from 'vitest';
import { DEFAULT_SCHEDULE } from '../src/shared/schedule.ts';
import { normalizePhone } from '../src/shared/phone.ts';
import { upcomingDays } from '../src/server/slots.ts';

// Среда, 13:30 по Москве.
const now = new Date('2026-12-23T10:30:00Z');

it('слоты идут каждый час 14 дней, прошедшие часы и выходные пропущены', () => {
  const days = upcomingDays(DEFAULT_SCHEDULE, now);

  expect(days).toHaveLength(14);
  expect(days[0]!.date).toBe('2026-12-23');
  expect(days[0]!.starts.map((start) => start.toISOString())).toEqual([
    '2026-12-23T11:00:00.000Z', // 14:00
    '2026-12-23T12:00:00.000Z',
    '2026-12-23T13:00:00.000Z',
    '2026-12-23T14:00:00.000Z',
    '2026-12-23T15:00:00.000Z', // 18:00, последний слот заканчивается в 19:00
  ]);
  expect(days.map((day) => day.starts.length)).toEqual([5, 9, 9, 0, 0, 9, 9, 9, 9, 9, 0, 0, 9, 9]);
});

it('рабочие часы и дата считаются в часовом поясе админа', () => {
  // Во Владивостоке в этот момент 20:30, рабочий день уже закончился.
  const [today, tomorrow] = upcomingDays(
    { ...DEFAULT_SCHEDULE, timeZone: 'Asia/Vladivostok' },
    now,
  );

  expect(today!.starts).toEqual([]);
  expect(tomorrow!.starts[0]!.toISOString()).toBe('2026-12-24T00:00:00.000Z'); // 10:00
});

it.each([
  ['+7 (999) 123-45-67', '+79991234567'],
  ['8 999 123 45 67', '+79991234567'],
  ['+8 999 123-45-67', '+79991234567'],
  ['9991234567', '+79991234567'],
  ['+375 29 123-45-67', '+375291234567'],
  ['812 123-45-67', '+78121234567'],
  ['12345', null],
  ['8 999 123-45-6', null], // забыли последнюю цифру
  ['+7 999 123-45-678', null],
  ['телефон', null],
])('телефон «%s» → %s', (input, expected) => {
  expect(normalizePhone(input)).toBe(expected);
});

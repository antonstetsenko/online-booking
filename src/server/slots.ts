import { DateTime } from 'luxon';
import { DAYS_AHEAD, type Schedule } from '../shared/schedule.ts';

/**
 * Ближайшие 14 дней, считая сегодняшний, в часовом поясе админа. Для каждого дня —
 * моменты начала слотов, которые ещё не наступили. По этому же списку проверяется запись,
 * поэтому нельзя записаться на прошедшее, нерабочее или слишком далёкое время.
 */
export function upcomingDays(schedule: Schedule, now = new Date()) {
  const today = DateTime.fromJSDate(now, { zone: schedule.timeZone }).startOf('day');

  return Array.from({ length: DAYS_AHEAD }, (_, offset) => {
    const day = today.plus({ days: offset });
    const starts: Date[] = [];
    if (schedule.days.includes(day.weekday)) {
      for (let hour = schedule.startHour; hour < schedule.endHour; hour++) {
        const start = day.set({ hour }).toJSDate();
        if (start > now) starts.push(start);
      }
    }
    return { date: day.toFormat('yyyy-MM-dd'), starts };
  });
}

export function isSlotOpen(schedule: Schedule, startsAt: Date) {
  return upcomingDays(schedule).some((day) =>
    day.starts.some((start) => start.getTime() === startsAt.getTime()),
  );
}

export function startOfToday(timeZone: string) {
  return DateTime.now().setZone(timeZone).startOf('day').toJSDate();
}

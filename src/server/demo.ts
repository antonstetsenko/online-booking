import { createBooking } from './bookings.ts';
import type { Database } from './db/index.ts';
import { admins, schedules } from './db/schema.ts';
import { upcomingDays } from './slots.ts';

const SLUG = 'demo';

// Все люди выдуманы, а кода 000 в российской нумерации нет: эти телефоны никому не принадлежат.
const OWNER = {
  firstName: 'Анна',
  lastName: 'Примерова',
  phone: '+70000000001',
  businessName: 'Демо-студия йоги',
};
const CLIENTS = [
  { firstName: 'Ольга', lastName: 'Тестова', phone: '+70000000011' },
  { firstName: 'Пётр', lastName: 'Образцов', phone: '+70000000012' },
  { firstName: 'Мария', lastName: 'Выдумкина', phone: '+70000000013' },
  { firstName: 'Иван', lastName: 'Условный', phone: '+70000000014' },
];

/** Создаёт демо-студию при первом запуске. Если она уже есть, ничего не делает. */
export async function createDemoStudio(db: Database) {
  await db.transaction(async (tx) => {
    const [owner] = await tx.insert(admins).values(OWNER).onConflictDoNothing().returning();
    if (!owner) return;

    const [schedule] = await tx
      .insert(schedules)
      .values({
        adminId: owner.id,
        slug: SLUG,
        days: [1, 2, 3, 4, 5, 6, 7],
        startHour: 9,
        endHour: 21,
        capacity: CLIENTS.length,
      })
      .returning();

    // Завтра в 10:00 остаётся последнее место, в 12:00 мест нет, послезавтра в 18:00 занята половина.
    const [, tomorrow, dayAfter] = upcomingDays(schedule!);
    const groups = [
      { startsAt: tomorrow!.starts[1]!, clients: CLIENTS.slice(1) },
      { startsAt: tomorrow!.starts[3]!, clients: CLIENTS },
      { startsAt: dayAfter!.starts[9]!, clients: CLIENTS.slice(0, 2) },
    ];
    for (const { startsAt, clients } of groups) {
      for (const client of clients) {
        await createBooking(tx, SLUG, { ...client, startsAt: startsAt.toISOString() });
      }
    }
  });
}

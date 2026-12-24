import { and, asc, count, eq, gte, isNull } from 'drizzle-orm';
import type { z } from 'zod';
import { SLOT_MINUTES } from '../shared/schedule.ts';
import type { bookingSchema } from '../shared/schemas.ts';
import { displayName } from './admins.ts';
import type { Database } from './db/index.ts';
import { admins, bookings, outgoingWebhooks, schedules, slots } from './db/schema.ts';
import { ApiError } from './errors.ts';
import { isSlotOpen, startOfToday, upcomingDays } from './slots.ts';

const calendarNotFound = () =>
  new ApiError(404, 'calendar_not_found', 'Календарь не найден. Проверьте ссылку');

export const bookingNotFound = () => new ApiError(404, 'booking_not_found', 'Запись не найдена');

/** Свободные слоты на 14 дней. Занятые клиенту не показываем. */
export async function getCalendar(db: Database, slug: string) {
  const [found] = await db
    .select({ schedule: schedules, admin: admins })
    .from(schedules)
    .innerJoin(admins, eq(admins.id, schedules.adminId))
    .where(eq(schedules.slug, slug));
  if (!found) throw calendarNotFound();
  const { schedule, admin } = found;

  const booked = await db
    .select({ startsAt: slots.startsAt, clients: count() })
    .from(slots)
    .innerJoin(bookings, and(eq(bookings.slotId, slots.id), isNull(bookings.cancelledAt)))
    .where(and(eq(slots.scheduleId, schedule.id), gte(slots.startsAt, new Date())))
    .groupBy(slots.startsAt);
  const clientsAt = new Map(booked.map((slot) => [slot.startsAt.getTime(), slot.clients]));

  return {
    title: displayName(admin),
    timeZone: schedule.timeZone,
    isGroup: schedule.capacity > 1,
    days: upcomingDays(schedule).map(({ date, starts }) => ({
      date,
      slots: starts
        .map((startsAt) => ({
          startsAt,
          freePlaces: schedule.capacity - (clientsAt.get(startsAt.getTime()) ?? 0),
        }))
        .filter((slot) => slot.freePlaces > 0),
    })),
  };
}

type NewBooking = Pick<
  z.output<typeof bookingSchema>,
  'firstName' | 'lastName' | 'phone' | 'startsAt'
>;

/**
 * Проверка лимита, запись и вебхук — одна транзакция. Одновременные запросы на один слот
 * выстраиваются в очередь на блокировке его строки, поэтому каждый видит уже готовый
 * результат предыдущего и лишний человек на последнее место не попадёт.
 */
export async function createBooking(db: Database, slug: string, input: NewBooking) {
  const { firstName, lastName, phone } = input;
  const startsAt = new Date(input.startsAt);

  return db.transaction(async (tx) => {
    // FOR SHARE не даёт админу поменять лимит, пока идёт запись. Другим записям не мешает.
    const [found] = await tx
      .select({ schedule: schedules, admin: admins })
      .from(schedules)
      .innerJoin(admins, eq(admins.id, schedules.adminId))
      .where(eq(schedules.slug, slug))
      .for('share', { of: schedules });
    if (!found) throw calendarNotFound();
    const { schedule, admin } = found;

    if (startsAt <= new Date()) {
      throw new ApiError(409, 'slot_past', 'Это время уже прошло. Выберите другое');
    }
    if (!isSlotOpen(schedule, startsAt)) {
      throw new ApiError(409, 'slot_closed', 'На это время записи нет. Выберите другое');
    }

    await tx.insert(slots).values({ scheduleId: schedule.id, startsAt }).onConflictDoNothing();
    const [slot] = await tx
      .select({ id: slots.id })
      .from(slots)
      .where(and(eq(slots.scheduleId, schedule.id), eq(slots.startsAt, startsAt)))
      .for('update');

    const booked = await tx
      .select({ phone: bookings.phone })
      .from(bookings)
      .where(and(eq(bookings.slotId, slot!.id), isNull(bookings.cancelledAt)));
    if (booked.some((booking) => booking.phone === phone)) {
      throw new ApiError(409, 'already_booked', 'Вы уже записаны на это время');
    }
    if (booked.length >= schedule.capacity) {
      throw new ApiError(409, 'slot_full', 'Это время только что заняли. Выберите другое');
    }

    const [booking] = await tx
      .insert(bookings)
      .values({ slotId: slot!.id, firstName, lastName, phone })
      .returning();

    await tx.insert(outgoingWebhooks).values({
      bookingId: booking!.id,
      payload: {
        event: 'booking.created',
        bookingId: booking!.id,
        createdAt: booking!.createdAt.toISOString(),
        startsAt: startsAt.toISOString(),
        endsAt: new Date(startsAt.getTime() + SLOT_MINUTES * 60_000).toISOString(),
        timeZone: schedule.timeZone,
        admin: {
          id: admin.id,
          firstName: admin.firstName,
          lastName: admin.lastName,
          businessName: admin.businessName,
        },
        client: { firstName, lastName, phone },
      },
    });

    return { id: booking!.id };
  });
}

/** Все записи телефона, к любым админам. */
export async function listClientBookings(db: Database, phone: string) {
  const now = new Date();
  const rows = await db
    .select({
      id: bookings.id,
      startsAt: slots.startsAt,
      cancelledAt: bookings.cancelledAt,
      timeZone: schedules.timeZone,
      admin: admins,
    })
    .from(bookings)
    .innerJoin(slots, eq(slots.id, bookings.slotId))
    .innerJoin(schedules, eq(schedules.id, slots.scheduleId))
    .innerJoin(admins, eq(admins.id, schedules.adminId))
    .where(eq(bookings.phone, phone))
    .orderBy(asc(slots.startsAt));

  return rows.map(
    ({ admin, cancelledAt, ...booking }) =>
      ({
        ...booking,
        title: displayName(admin),
        status: cancelledAt ? 'cancelled' : booking.startsAt > now ? 'upcoming' : 'past',
      }) as const,
  );
}

/**
 * Место освобождается сразу: занятые места считаются только по неотменённым записям.
 * Чужая запись неотличима от несуществующей, чтобы по ответу нельзя было её нащупать.
 */
export async function cancelBooking(db: Database, phone: string, bookingId: string) {
  const [booking] = await db
    .select({ startsAt: slots.startsAt })
    .from(bookings)
    .innerJoin(slots, eq(slots.id, bookings.slotId))
    .where(and(eq(bookings.id, bookingId), eq(bookings.phone, phone)));
  if (!booking) throw bookingNotFound();
  if (booking.startsAt <= new Date()) {
    throw new ApiError(409, 'booking_past', 'Прошедшую запись отменить нельзя');
  }

  await db
    .update(bookings)
    .set({ cancelledAt: new Date() })
    .where(and(eq(bookings.id, bookingId), isNull(bookings.cancelledAt)));
}

/** Кто записан к админу с начала сегодняшнего дня. */
export function listAdminBookings(db: Database, schedule: typeof schedules.$inferSelect) {
  return db
    .select({
      id: bookings.id,
      startsAt: slots.startsAt,
      firstName: bookings.firstName,
      lastName: bookings.lastName,
      phone: bookings.phone,
    })
    .from(bookings)
    .innerJoin(slots, eq(slots.id, bookings.slotId))
    .where(
      and(
        eq(slots.scheduleId, schedule.id),
        isNull(bookings.cancelledAt),
        gte(slots.startsAt, startOfToday(schedule.timeZone)),
      ),
    )
    .orderBy(asc(slots.startsAt), asc(bookings.createdAt));
}

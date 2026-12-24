import { isNull } from 'drizzle-orm';
import {
  index,
  integer,
  json,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { TimeZone } from '../../shared/schedule.ts';
import type { WebhookPayload } from '../webhooks.ts';

// Все моменты времени хранятся в timestamptz, то есть в UTC.
const moment = (name: string) => timestamp(name, { withTimezone: true });

export const admins = pgTable('admins', {
  id: uuid('id').primaryKey().defaultRandom(),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  phone: text('phone').notNull().unique(),
  businessName: text('business_name'),
  createdAt: moment('created_at').notNull().defaultNow(),
});

/** Появляется, когда админ сохранил настройку. Вместе со строкой появляется и ссылка (slug). */
export const schedules = pgTable('schedules', {
  id: uuid('id').primaryKey().defaultRandom(),
  adminId: uuid('admin_id')
    .notNull()
    .unique()
    .references(() => admins.id),
  slug: text('slug').notNull().unique(),
  days: smallint('days').array().notNull(),
  startHour: smallint('start_hour').notNull(),
  endHour: smallint('end_hour').notNull(),
  capacity: smallint('capacity').notNull(),
  timeZone: text('time_zone').$type<TimeZone>().notNull().default('Europe/Moscow'),
});

/** Строка создаётся при первой записи на это время. Её блокировка и защищает лимит участников. */
export const slots = pgTable(
  'slots',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    scheduleId: uuid('schedule_id')
      .notNull()
      .references(() => schedules.id),
    startsAt: moment('starts_at').notNull(),
  },
  (table) => [unique('slots_schedule_starts_at').on(table.scheduleId, table.startsAt)],
);

/** Клиент — это подтверждённый телефон, отдельной регистрации и таблицы клиентов нет. */
export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slotId: uuid('slot_id')
      .notNull()
      .references(() => slots.id),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    phone: text('phone').notNull(),
    createdAt: moment('created_at').notNull().defaultNow(),
    cancelledAt: moment('cancelled_at'),
  },
  (table) => [
    // Второй рубеж после проверки в коде: один телефон — одна действующая запись на слот.
    uniqueIndex('bookings_active_slot_phone')
      .on(table.slotId, table.phone)
      .where(isNull(table.cancelledAt)),
    index('bookings_phone').on(table.phone),
  ],
);

export const sessions = pgTable('sessions', {
  tokenHash: text('token_hash').primaryKey(),
  role: text('role').$type<'admin' | 'client'>().notNull(),
  phone: text('phone').notNull(),
  expiresAt: moment('expires_at').notNull(),
});

/** Исходящие вебхуки. Строка пишется в одной транзакции с записью, отправляет их отдельный цикл. */
export const outgoingWebhooks = pgTable(
  'outgoing_webhooks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id),
    payload: json('payload').$type<WebhookPayload>().notNull(),
    attempts: integer('attempts').notNull().default(0),
    nextAttemptAt: moment('next_attempt_at').notNull().defaultNow(),
    deliveredAt: moment('delivered_at'),
  },
  (table) => [
    index('outgoing_webhooks_pending').on(table.nextAttemptAt).where(isNull(table.deliveredAt)),
  ],
);

/** Хранилище заглушки: что «внешняя система» получила по HTTP. */
export const receivedWebhooks = pgTable('received_webhooks', {
  id: uuid('id').primaryKey().defaultRandom(),
  // Повторяет admin.id из тела. Поиск внутри json падал бы целиком из-за одного тела с битым символом.
  adminId: uuid('admin_id').notNull(),
  payload: json('payload').$type<WebhookPayload>().notNull(),
  receivedAt: moment('received_at').notNull().defaultNow(),
});

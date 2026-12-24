import { randomInt } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { z } from 'zod';
import type { Schedule } from '../shared/schedule.ts';
import type { registerSchema } from '../shared/schemas.ts';
import type { Database } from './db/index.ts';
import { admins, schedules } from './db/schema.ts';
import { ApiError } from './errors.ts';

type Admin = typeof admins.$inferSelect;

/** Название, которое видит клиент: бизнес, а если его не указали — имя админа. */
export const displayName = (admin: Pick<Admin, 'businessName' | 'firstName' | 'lastName'>) =>
  admin.businessName ?? `${admin.firstName} ${admin.lastName}`;

export async function registerAdmin(
  db: Database,
  { firstName, lastName, phone, businessName }: z.output<typeof registerSchema>,
) {
  const [admin] = await db
    .insert(admins)
    .values({ firstName, lastName, phone, businessName: businessName || null })
    .onConflictDoNothing({ target: admins.phone })
    .returning();
  if (!admin) {
    throw new ApiError(409, 'phone_taken', 'Этот номер уже зарегистрирован. Нажмите «Войти»');
  }
  return admin;
}

export async function findAdmin(db: Database, phone: string) {
  const [admin] = await db.select().from(admins).where(eq(admins.phone, phone));
  if (!admin) {
    throw new ApiError(
      404,
      'not_registered',
      'Такого номера нет. Проверьте его или зарегистрируйтесь',
    );
  }
  return admin;
}

/** Первое сохранение создаёт ссылку, следующие меняют только настройки: ссылка остаётся прежней. */
export async function saveSchedule(db: Database, adminId: string, schedule: Schedule) {
  const [saved] = await db
    .insert(schedules)
    .values({ ...schedule, adminId, slug: createSlug() })
    .onConflictDoUpdate({ target: schedules.adminId, set: schedule })
    .returning();
  return saved!;
}

// Без похожих символов вроде 0 и o: ссылку могут продиктовать или перепечатать.
const SLUG_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const createSlug = () =>
  Array.from({ length: 10 }, () => SLUG_ALPHABET[randomInt(SLUG_ALPHABET.length)]).join('');

import { z } from 'zod';
import { normalizePhone } from './phone.ts';
import { MAX_CAPACITY, TIME_ZONES, type TimeZone } from './schedule.ts';

// Одни и те же схемы проверяют форму в браузере и запрос на сервере.

const text = (requiredMessage: string) =>
  z.string().trim().min(1, requiredMessage).max(100, 'Не длиннее 100 символов');

const phone = z.string().transform((value, ctx) => {
  const normalized = normalizePhone(value);
  if (normalized) return normalized;
  ctx.addIssue({ code: 'custom', message: 'Проверьте номер телефона' });
  return z.NEVER;
});

const code = z
  .string()
  .trim()
  .regex(/^\d{4}$/, 'Введите 4 цифры');

const person = {
  firstName: text('Введите имя'),
  lastName: text('Введите фамилию'),
  phone,
};

export const loginSchema = z.object({ phone, code });

export const registerSchema = z.object({
  ...person,
  businessName: z.string().trim().max(100, 'Не длиннее 100 символов').optional(),
  code,
});

export const contactsSchema = z.object({ ...person, code });

export const bookingSchema = contactsSchema.extend({ startsAt: z.iso.datetime() });

export const scheduleSchema = z
  .object({
    days: z
      .array(z.int().min(1).max(7))
      .min(1, 'Выберите хотя бы один рабочий день')
      .transform((days) => [...new Set(days)].sort()),
    startHour: z.int().min(0).max(23),
    endHour: z.int().min(1).max(24),
    capacity: z.int().min(1).max(MAX_CAPACITY),
    timeZone: z.enum(Object.keys(TIME_ZONES) as TimeZone[]),
  })
  .refine((schedule) => schedule.startHour < schedule.endHour, {
    path: ['endHour'],
    message: 'Конец рабочего дня должен быть позже начала',
  });

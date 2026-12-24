import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { inject } from 'vitest';
import { DEFAULT_SCHEDULE, type Schedule } from '../src/shared/schedule.ts';
import { createApp } from '../src/server/app.ts';
import { openDatabase } from '../src/server/db/index.ts';

export async function createEmptyDatabase() {
  const server = inject('postgresUrl');
  const name = `test_${randomUUID().replaceAll('-', '')}`;
  const client = new pg.Client({ connectionString: `${server}/postgres` });
  await client.connect();
  await client.query(`create database ${name}`);
  await client.end();
  return `${server}/${name}`;
}

/** Приложение с отдельной пустой базой. Соединений хватает, чтобы 20 запросов шли действительно разом. */
export async function startTestApp() {
  const { db, close } = await openDatabase(await createEmptyDatabase(), 25);
  return { db, close, app: createApp({ db, publicUrl: 'https://booking.example' }) };
}

type App = Awaited<ReturnType<typeof startTestApp>>['app'];

/** Посетитель со своими cookie, как отдельный браузер. */
export function openBrowser(app: App) {
  const cookies = new Map<string, string>();

  return async (method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown) => {
    const response = await app.request(`/api${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join('; '),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(cookie)!;
      cookies.set(name!, value!);
    }
    return { status: response.status, body: (await response.json()) as any };
  };
}

let phoneCounter = 0;
export const newPhone = () => `+7000${String(++phoneCounter).padStart(7, '0')}`;

export const person = (phone = newPhone()) => ({
  firstName: 'Тест',
  lastName: 'Тестов',
  phone,
  code: '0000',
});

/** Регистрирует админа, сохраняет расписание и возвращает его браузер и адрес календаря. */
export async function createStudio(app: App, schedule: Partial<Schedule> = {}, phone = newPhone()) {
  const admin = openBrowser(app);
  await admin('POST', '/admin/register', person(phone));
  const { body } = await admin('PUT', '/admin/schedule', { ...DEFAULT_SCHEDULE, ...schedule });
  const calendar = `/calendars/${body.link.split('/').pop()}`;

  const freeSlots = async (): Promise<string[]> => {
    const { body: data } = await openBrowser(app)('GET', calendar);
    return data.days.flatMap((day: { slots: { startsAt: string }[] }) =>
      day.slots.map((slot) => slot.startsAt),
    );
  };
  return { admin, calendar, freeSlots, link: body.link as string };
}

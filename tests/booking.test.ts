import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sessions } from '../src/server/db/schema.ts';
import { DEFAULT_SCHEDULE } from '../src/shared/schedule.ts';
import { createStudio, newPhone, openBrowser, person, startTestApp } from './helpers.ts';

let test: Awaited<ReturnType<typeof startTestApp>>;
beforeAll(async () => {
  test = await startTestApp();
});
afterAll(() => test.close());

describe('лимит участников', () => {
  it.each([
    { format: 'индивидуальный', capacity: 1 },
    { format: 'групповой на пятерых', capacity: 5 },
  ])(
    'из 20 одновременных запросов на последнее место проходит один: $format',
    async ({ capacity }) => {
      const { admin, calendar, freeSlots } = await createStudio(test.app, { capacity });
      const [startsAt] = await freeSlots();
      const book = () =>
        openBrowser(test.app)('POST', `${calendar}/bookings`, { ...person(), startsAt });

      for (let taken = 0; taken < capacity - 1; taken++) expect((await book()).status).toBe(201);
      const responses = await Promise.all(Array.from({ length: 20 }, book));

      expect(responses.filter(({ status }) => status === 201)).toHaveLength(1);
      expect(responses.filter(({ body }) => body.code === 'slot_full')).toHaveLength(19);
      expect((await admin('GET', '/admin/bookings')).body).toHaveLength(capacity);
      expect(await freeSlots()).not.toContain(startsAt);
    },
  );
});

describe('отмена', () => {
  it('сразу возвращает место', async () => {
    const { calendar, freeSlots } = await createStudio(test.app);
    const [startsAt] = await freeSlots();
    const client = openBrowser(test.app);

    const { body } = await client('POST', `${calendar}/bookings`, { ...person(), startsAt });
    expect(await freeSlots()).not.toContain(startsAt);

    expect((await client('POST', `/client/bookings/${body.id}/cancel`)).status).toBe(200);
    expect(await freeSlots()).toContain(startsAt);

    const next = await openBrowser(test.app)('POST', `${calendar}/bookings`, {
      ...person(),
      startsAt,
    });
    expect(next.status).toBe(201);
  });

  it('чужую запись нельзя увидеть и отменить', async () => {
    const { calendar, freeSlots } = await createStudio(test.app);
    const [startsAt] = await freeSlots();
    const owner = openBrowser(test.app);
    const { body } = await owner('POST', `${calendar}/bookings`, { ...person(), startsAt });
    const cancelPath = `/client/bookings/${body.id}/cancel`;

    const stranger = openBrowser(test.app);
    expect((await stranger('GET', '/client/bookings')).status).toBe(401);
    expect((await stranger('POST', cancelPath)).status).toBe(401);

    await stranger('POST', '/client/login', { phone: newPhone(), code: '0000' });
    expect((await stranger('GET', '/client/bookings')).body.bookings).toEqual([]);
    expect((await stranger('POST', cancelPath)).status).toBe(404);

    const mine = (await owner('GET', '/client/bookings')).body.bookings;
    expect(mine).toMatchObject([{ id: body.id, status: 'upcoming' }]);
  });
});

describe('правила записи', () => {
  it('один телефон занимает в слоте одно место, как бы его ни набрали', async () => {
    const { admin, calendar, freeSlots } = await createStudio(test.app, { capacity: 10 });
    const [startsAt] = await freeSlots();
    const spellings = ['+7 (999) 000-00-01', '8 999 000 00 01', '9990000001', '+79990000001'];

    const responses = await Promise.all(
      spellings.map((phone) =>
        openBrowser(test.app)('POST', `${calendar}/bookings`, { ...person(phone), startsAt }),
      ),
    );

    expect(responses.filter(({ status }) => status === 201)).toHaveLength(1);
    expect(responses.filter(({ body }) => body.code === 'already_booked')).toHaveLength(3);
    expect((await admin('GET', '/admin/bookings')).body).toHaveLength(1);
  });

  it('на прошедшее и закрытое для записи время не записаться', async () => {
    const allDay = { days: [1, 2, 3, 4, 5, 6, 7], startHour: 0, endHour: 24 };
    const { calendar, freeSlots } = await createStudio(test.app, allDay);
    const hour = 60 * 60 * 1000;
    const book = async (startsAt: number) => {
      const body = { ...person(), startsAt: new Date(startsAt).toISOString() };
      return (await openBrowser(test.app)('POST', `${calendar}/bookings`, body)).body.code;
    };

    const slots = await freeSlots();
    const currentHour = Math.floor(Date.now() / hour) * hour;
    expect(await book(currentHour)).toBe('slot_past');
    expect(await book(Date.parse(slots[0]!) + hour / 2)).toBe('slot_closed');
    expect(await book(Date.parse(slots.at(-1)!) + hour)).toBe('slot_closed');
  });

  it('один телефон работает и как админ, и как клиент, в том числе в одном браузере', async () => {
    const phone = newPhone();
    const { admin: browser, calendar, freeSlots, link } = await createStudio(test.app, {}, phone);
    const [startsAt] = await freeSlots();

    const booking = await browser('POST', `${calendar}/bookings`, { ...person(phone), startsAt });
    expect(booking.status).toBe(201);
    expect((await browser('GET', '/client/bookings')).body.bookings).toHaveLength(1);
    expect((await browser('GET', '/admin/me')).body.link).toBe(link);
    expect((await browser('GET', '/admin/bookings')).body).toMatchObject([{ phone }]);
  });

  it('клиент видит записи к разным админам, у каждой название своего бизнеса', async () => {
    const phone = newPhone();
    const book = async (businessName: string, slotNumber: number) => {
      const admin = openBrowser(test.app);
      await admin('POST', '/admin/register', { ...person(), businessName });
      const { link } = (await admin('PUT', '/admin/schedule', DEFAULT_SCHEDULE)).body;
      const calendar = `/calendars/${link.split('/').pop()}`;
      const { days } = (await admin('GET', calendar)).body;
      const { startsAt } = days.flatMap((day: any) => day.slots)[slotNumber];
      const booking = { ...person(phone), startsAt };
      const { body } = await openBrowser(test.app)('POST', `${calendar}/bookings`, booking);
      return { id: body.id, title: businessName, startsAt };
    };
    const booked = [await book('Барбершоп «Север»', 0), await book('Студия «Юг»', 1)];

    const client = openBrowser(test.app);
    await client('POST', '/client/login', { phone, code: '0000' });
    expect((await client('GET', '/client/bookings')).body.bookings).toMatchObject(booked);
  });

  it('без верного кода нет ни записи, ни входа', async () => {
    const { admin, calendar, freeSlots } = await createStudio(test.app);
    const [startsAt] = await freeSlots();
    const client = openBrowser(test.app);

    const wrong = { ...person(), code: '1111' };
    expect((await client('POST', `${calendar}/bookings`, { ...wrong, startsAt })).status).toBe(400);
    expect((await client('POST', '/client/login', wrong)).status).toBe(400);
    expect((await client('GET', '/client/bookings')).status).toBe(401);
    expect((await admin('GET', '/admin/bookings')).body).toEqual([]);
  });
});

describe('сессии', () => {
  it('сессия клиента не открывает кабинет админа, даже если телефон тот же', async () => {
    const phone = newPhone();
    await createStudio(test.app, {}, phone);
    const login = await test.app.request('/api/client/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ phone, code: '0000' }),
    });
    const [, token] = /client_session=([^;]+)/.exec(login.headers.get('set-cookie')!)!;

    const open = (path: string, cookie: string) =>
      test.app.request(`/api${path}`, { headers: { cookie } });
    expect((await open('/client/bookings', `client_session=${token}`)).status).toBe(200);
    expect((await open('/admin/me', `admin_session=${token}`)).status).toBe(401);
  });

  it('просроченная сессия требует войти заново', async () => {
    const { admin } = await createStudio(test.app);
    expect((await admin('GET', '/admin/me')).status).toBe(200);

    await test.db.update(sessions).set({ expiresAt: new Date() });
    expect((await admin('GET', '/admin/me')).status).toBe(401);
  });
});

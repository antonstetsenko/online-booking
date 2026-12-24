import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { outgoingWebhooks } from '../src/server/db/schema.ts';
import { deliverDueWebhooks, startWebhookSender } from '../src/server/webhooks.ts';
import { createStudio, openBrowser, person, startTestApp } from './helpers.ts';

let test: Awaited<ReturnType<typeof startTestApp>>;
beforeAll(async () => {
  test = await startTestApp();
});
afterAll(() => test.close());

async function book() {
  const studio = await createStudio(test.app);
  const [startsAt] = await studio.freeSlots();
  const { status, body } = await openBrowser(test.app)('POST', `${studio.calendar}/bookings`, {
    ...person(),
    startsAt,
  });
  expect(status).toBe(201);
  return { ...studio, startsAt, bookingId: body.id as string };
}

/** Внешняя система, которая записывает всё полученное и отвечает заданным статусом. */
async function startReceiver() {
  const received: { bookingId: string }[] = [];
  const receiver = { status: 200, received, url: '', stop: () => server.close() };
  const server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    received.push(JSON.parse(body));
    response.writeHead(receiver.status).end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  receiver.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return receiver;
}

const makeAllDue = () => test.db.update(outgoingWebhooks).set({ nextAttemptAt: new Date() });

it('запись создаётся при недоступном приёмнике, а вебхук повторяется, пока его не примут', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const { bookingId, startsAt } = await book();
  const switchedOff = await startReceiver();
  switchedOff.stop();
  const receiver = await startReceiver();

  await deliverDueWebhooks(test.db, switchedOff.url);
  await deliverDueWebhooks(test.db, receiver.url);
  expect(receiver.received).toHaveLength(0); // время повтора ещё не пришло

  receiver.status = 500;
  await makeAllDue();
  await deliverDueWebhooks(test.db, receiver.url);
  receiver.status = 200;
  await makeAllDue();
  await deliverDueWebhooks(test.db, receiver.url);
  await makeAllDue();
  await deliverDueWebhooks(test.db, receiver.url); // принятое больше не отправляется
  receiver.stop();

  expect(receiver.received).toHaveLength(2);
  expect(receiver.received[1]).toMatchObject({ event: 'booking.created', bookingId, startsAt });
  const [webhook] = await test.db.select().from(outgoingWebhooks);
  expect(webhook).toMatchObject({ bookingId, attempts: 3, deliveredAt: expect.any(Date) });
});

it('в заглушке админ видит только вебхуки своих записей', async () => {
  const mine = await book();
  const other = await book();
  for (const webhook of await test.db.select().from(outgoingWebhooks)) {
    await openBrowser(test.app)('POST', '/webhook-stub', webhook.payload);
  }

  const { body } = await mine.admin('GET', '/admin/webhooks');
  expect(body).toMatchObject([{ payload: { bookingId: mine.bookingId } }]);
  expect(JSON.stringify(body)).not.toContain(other.bookingId);
  expect((await openBrowser(test.app)('GET', '/admin/webhooks')).status).toBe(401);
});

it('чужой вебхук с битыми символами не ломает страницу админа', async () => {
  const { admin, bookingId } = await book();
  const [webhook] = await test.db
    .select()
    .from(outgoingWebhooks)
    .where(eq(outgoingWebhooks.bookingId, bookingId));
  const broken = {
    ...webhook!.payload,
    admin: { ...webhook!.payload.admin, id: randomUUID(), firstName: '\0' },
    client: { ...webhook!.payload.client, firstName: '\ud800' },
  };

  expect((await openBrowser(test.app)('POST', '/webhook-stub', broken)).status).toBe(200);
  expect(await admin('GET', '/admin/webhooks')).toEqual({ status: 200, body: [] });
});

it('цикл отправки сам доставляет вебхук новой записи', async () => {
  const receiver = await startReceiver();
  const stopSender = startWebhookSender(test.db, receiver.url);
  const { bookingId } = await book();

  await vi.waitFor(
    () => expect(receiver.received.map((webhook) => webhook.bookingId)).toContain(bookingId),
    { timeout: 5_000 },
  );
  await stopSender();
  receiver.stop();
});

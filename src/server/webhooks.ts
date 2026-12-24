import { setTimeout as sleep } from 'node:timers/promises';
import { and, eq, inArray, isNull, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from './db/index.ts';
import { outgoingWebhooks } from './db/schema.ts';

export const webhookPayloadSchema = z.object({
  event: z.literal('booking.created'),
  bookingId: z.uuid(),
  createdAt: z.iso.datetime(),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  timeZone: z.string(),
  admin: z.object({
    id: z.uuid(),
    firstName: z.string(),
    lastName: z.string(),
    businessName: z.string().nullable(),
  }),
  client: z.object({ firstName: z.string(), lastName: z.string(), phone: z.string() }),
});
export type WebhookPayload = z.infer<typeof webhookPayloadSchema>;

const TIMEOUT_MS = 5_000;
const POLL_INTERVAL_MS = 1_000;
const BATCH_SIZE = 20;

/**
 * Отправляет вебхуки, которым подошло время. Следующая попытка назначается ещё до отправки:
 * через 10, 20, 40… секунд, но не реже раза в час. Поэтому и отказ приёмника, и падение
 * процесса посреди отправки заканчиваются одинаково — повтором. Вебхук может прийти дважды,
 * приёмник узнаёт повтор по bookingId.
 */
export async function deliverDueWebhooks(db: Database, url: string) {
  const due = db
    .select({ id: outgoingWebhooks.id })
    .from(outgoingWebhooks)
    .where(
      and(isNull(outgoingWebhooks.deliveredAt), lte(outgoingWebhooks.nextAttemptAt, sql`now()`)),
    )
    .orderBy(outgoingWebhooks.nextAttemptAt)
    .limit(BATCH_SIZE)
    .for('update', { skipLocked: true });

  const claimed = await db
    .update(outgoingWebhooks)
    .set({
      attempts: sql`${outgoingWebhooks.attempts} + 1`,
      // Степень ограничена: иначе через тысячу попыток число переполнится и встанет вся очередь.
      nextAttemptAt: sql`now() + interval '1 second'
        * least(10 * power(2, least(${outgoingWebhooks.attempts}, 10)), 3600)`,
    })
    .where(inArray(outgoingWebhooks.id, due))
    .returning();

  await Promise.all(
    claimed.map(async (webhook) => {
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(webhook.payload),
          redirect: 'manual',
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        await response.body?.cancel();
        if (!response.ok) throw new Error(`приёмник ответил ${response.status}`);
      } catch (error) {
        const reason = error instanceof Error ? (error.cause ?? error.message) : error;
        console.warn(
          `Вебхук ${webhook.id}, попытка ${webhook.attempts}: ${reason}.`,
          `Повтор после ${webhook.nextAttemptAt.toISOString()}`,
        );
        return;
      }
      await db
        .update(outgoingWebhooks)
        .set({ deliveredAt: sql`now()` })
        .where(eq(outgoingWebhooks.id, webhook.id));
    }),
  );
}

/** Цикл отправки живёт отдельно от запросов, поэтому приёмник никак не влияет на саму запись. */
export function startWebhookSender(db: Database, url: string) {
  const stop = new AbortController();

  const loop = (async () => {
    while (!stop.signal.aborted) {
      await deliverDueWebhooks(db, url).catch((error) =>
        console.error('Отправка вебхуков:', error),
      );
      await sleep(POLL_INTERVAL_MS, undefined, { signal: stop.signal }).catch(() => {});
    }
  })();

  return async () => {
    stop.abort();
    await loop;
  };
}

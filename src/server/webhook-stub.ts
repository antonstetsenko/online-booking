import { desc, eq } from 'drizzle-orm';
import type { Database } from './db/index.ts';
import { receivedWebhooks } from './db/schema.ts';
import type { WebhookPayload } from './webhooks.ts';

// Заглушка внешней системы. С остальным приложением её связывает только HTTP-запрос
// на /api/webhook-stub: чтобы заменить её настоящей системой, достаточно поменять WEBHOOK_URL.

export async function receiveWebhook(db: Database, payload: WebhookPayload) {
  await db.insert(receivedWebhooks).values({ adminId: payload.admin.id, payload });
}

/** В теле вебхука есть имя и телефон клиента, поэтому админ видит только вебхуки своих записей. */
export function listReceivedWebhooks(db: Database, adminId: string) {
  return db
    .select()
    .from(receivedWebhooks)
    .where(eq(receivedWebhooks.adminId, adminId))
    .orderBy(desc(receivedWebhooks.receivedAt))
    .limit(50);
}

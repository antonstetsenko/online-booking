import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { drizzle, type NodePgQueryResultHKT } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type { PgDatabase } from 'drizzle-orm/pg-core';
import pg from 'pg';

/** Подходит и для обычного подключения, и для открытой транзакции. */
export type Database = PgDatabase<NodePgQueryResultHKT>;

const migrationsFolder = fileURLToPath(new URL('../../../drizzle', import.meta.url));

/** Подключается к базе и накатывает недостающие миграции. */
export async function openDatabase(url: string, maxConnections = 10) {
  const pool = new pg.Pool({ connectionString: url, max: maxConnections });
  // Без обработчика обрыв простаивающего соединения уронил бы процесс.
  pool.on('error', (error) => console.error('Потеряно соединение с базой:', error.message));

  const db = drizzle(pool);
  // Хостинг может запустить сразу несколько копий сервера: мигрирует первая, остальные её ждут.
  await db.transaction(async (lock) => {
    await lock.execute(sql`select pg_advisory_xact_lock(1)`);
    await migrate(db, { migrationsFolder });
  });
  return { db, close: () => pool.end() };
}

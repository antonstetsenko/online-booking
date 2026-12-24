import { readFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { openDatabase } from './db/index.ts';
import { createDemoStudio } from './demo.ts';
import { createPage } from './page.ts';
import { startWebhookSender } from './webhooks.ts';

const config = loadConfig(process.env);

const database = await openDatabase(config.databaseUrl);
await createDemoStudio(database.db);

const site = { db: database.db, publicUrl: config.publicUrl };
const app = createApp(site);
const page = createPage({ ...site, template: await readFile('dist/index.html', 'utf8') });
// Главная стоит раньше файлов: иначе на '/' ушёл бы сам шаблон dist/index.html, без превью.
app.on('GET', ['/', '/b/:slug'], page);
app.use(serveStatic({ root: 'dist' }));
// Остальные адреса — тоже страницы приложения, их разбирает роутер в браузере.
app.get('*', page);

const server = serve({ fetch: app.fetch, port: config.port }, () =>
  console.log(`Сервис запущен: ${config.publicUrl}`),
) as Server;
const stopWebhookSender = startWebhookSender(database.db, config.webhookUrl);

async function shutdown() {
  // Начатым запросам ещё нужна база: иначе клиент увидел бы ошибку, хотя запись уже создана.
  const requestsDone = new Promise((resolve) => server.close(resolve));
  // Браузер держит соединение открытым и после ответа, поэтому освободившиеся закрываем сами.
  setInterval(() => server.closeIdleConnections(), 100);
  await Promise.all([requestsDone, stopWebhookSender()]);
  await database.close();
  process.exit(0);
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);

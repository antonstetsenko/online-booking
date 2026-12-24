import { readFile } from 'node:fs/promises';
import { Hono } from 'hono';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createPage } from '../src/server/page.ts';
import { DEFAULT_SCHEDULE } from '../src/shared/schedule.ts';
import { openBrowser, person, startTestApp } from './helpers.ts';

let test: Awaited<ReturnType<typeof startTestApp>>;
let site: Hono;
beforeAll(async () => {
  test = await startTestApp();
  const template = await readFile('index.html', 'utf8');
  const page = createPage({ db: test.db, publicUrl: 'https://booking.example', template });
  site = new Hono().get('/b/:slug', page);
});
afterAll(() => test.close());

it('превью показывает название бизнеса как текст, а не как разметку', async () => {
  const admin = openBrowser(test.app);
  const businessName = `Студия "Ёлка" <script>$&</script>`;
  await admin('POST', '/admin/register', { ...person(), businessName });
  const { link } = (await admin('PUT', '/admin/schedule', DEFAULT_SCHEDULE)).body;

  const page = await (await site.request(link)).text();

  expect(page).toContain(
    '<meta property="og:title" content="Студия &quot;Ёлка&quot; &lt;script&gt;$&amp;&lt;/script&gt;" />',
  );
  expect(page).toContain(`<meta property="og:url" content="${link}" />`);
  expect(page).toContain('<meta property="og:image" content="https://booking.example/og.png" />');
});

it('по неверной ссылке страница открывается с общим превью', async () => {
  const response = await site.request('/b/nosuch');

  expect(response.status).toBe(200);
  expect(await response.text()).toContain('content="Запись клиентов по ссылке"');
});

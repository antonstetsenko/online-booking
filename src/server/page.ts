import type { Context } from 'hono';
import { html } from 'hono/html';
import { getCalendar } from './bookings.ts';
import type { Database } from './db/index.ts';

const SERVICE = {
  title: 'Запись клиентов по ссылке',
  description:
    'Бизнес отправляет ссылку на своё расписание, а клиенты сами выбирают удобное время.',
};

/**
 * Страница приложения с тегами Open Graph, из которых мессенджер строит превью ссылки.
 * Теги вставляет сервер: JavaScript мессенджеры не выполняют.
 */
export function createPage({
  db,
  publicUrl,
  template,
}: {
  db: Database;
  publicUrl: string;
  template: string;
}) {
  async function describe(slug?: string) {
    if (!slug) return SERVICE;
    try {
      const { title } = await getCalendar(db, slug);
      return { title, description: 'Выберите удобное время и запишитесь. Регистрация не нужна.' };
    } catch {
      // Страница важнее превью: она откроется и сама покажет, что не так со ссылкой или базой.
      return SERVICE;
    }
  }

  return async (c: Context) => {
    const { title, description } = await describe(c.req.param('slug'));
    const tags = await html`
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content="Онлайн-запись" />
      <meta property="og:locale" content="ru_RU" />
      <meta property="og:title" content="${title}" />
      <meta property="og:description" content="${description}" />
      <meta property="og:url" content="${publicUrl}${c.req.path}" />
      <meta property="og:image" content="${publicUrl}/og.png" />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content="Онлайн-запись: выбор свободного времени" />
      <meta name="twitter:card" content="summary_large_image" />
    `;
    // Замена через функцию: в обычной строке замены сочетания вроде $& из названия сработали бы как команды.
    return c.html(template.replace('</head>', () => `${tags}</head>`));
  };
}

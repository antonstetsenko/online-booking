import { expect, test } from '@playwright/test';

// Выдуманный номер, свой в каждом прогоне. Он один и у админа, и у клиента.
const phone = `8 000 ${String(Date.now()).slice(-7)}`;

test('регистрация, расписание, ссылка, запись, отмена, вебхук', async ({ page, baseURL }) => {
  let step = 0;
  /** Снимает экран и проверяет, что на ширине 390 px ничего не уезжает вбок. */
  async function shot(name: string) {
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width, `экран «${name}» шире телефона`).toBeLessThanOrEqual(390);
    const number = String(++step).padStart(2, '0');
    await page.screenshot({ path: `docs/screenshots/${number}-${name}.png`, fullPage: true });
  }
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const link = (name: string) => page.getByRole('link', { name, exact: true });

  await page.goto('/');
  await shot('home');

  // Экран 1: регистрация вместе с кодом.
  await link('Зарегистрироваться').tap();
  await page.getByLabel('Имя', { exact: true }).fill('Вера');
  await page.getByLabel('Фамилия').fill('Придуманная');
  await page.getByLabel('Телефон').fill(phone);
  await page.getByLabel('Название бизнеса').fill('Мастерская «Пример»');
  await button('Получить код').tap();
  await expect(page.getByLabel('Код подтверждения')).toBeFocused();
  await shot('registration');
  await page.getByLabel('Код подтверждения').pressSequentially('0000');

  // Экран 2: расписание уже заполнено.
  await expect(page.getByRole('heading', { name: 'Расписание' })).toBeVisible();
  for (const day of ['Пн', 'Вт', 'Ср', 'Чт', 'Пт']) {
    await expect(page.getByRole('checkbox', { name: day })).toBeChecked();
  }
  for (const day of ['Сб', 'Вс']) {
    await expect(page.getByRole('checkbox', { name: day })).not.toBeChecked();
  }
  await expect(page.getByLabel('Начало')).toHaveValue('10');
  await expect(page.getByLabel('Конец')).toHaveValue('19');
  await expect(page.getByLabel('Часовой пояс')).toHaveValue('Europe/Moscow');
  await expect(page.getByRole('radio', { name: 'Индивидуальный' })).toBeChecked();
  await shot('schedule');
  await button('Сохранить и получить ссылку').tap();

  // Экран 3: готовая ссылка.
  await expect(page.getByText('Всё готово!')).toBeVisible();
  const calendarUrl = (await link('Открыть как клиент').getAttribute('href'))!;
  expect(calendarUrl).toContain(`${baseURL}/b/`);
  await expect(page.getByText(calendarUrl)).toBeVisible();
  await shot('link');

  // Клиент открывает ссылку в том же браузере и выбирает последний доступный день, 12:00.
  await page.goto(calendarUrl);
  const days = page.locator('button[aria-pressed]:enabled');
  await days.last().tap();
  const day = (await days.last().getAttribute('aria-label'))!;
  await shot('booking-time');
  await button('12:00').tap();

  // «Назад» возвращает к выбору времени, а выбранный день остаётся.
  await link('Назад').tap();
  await expect(days.last()).toHaveAttribute('aria-pressed', 'true');
  await button('12:00').tap();

  await expect(page.getByText(day)).toBeVisible();
  await expect(page.getByText('12:00–13:00')).toBeVisible();
  await page.getByLabel('Имя', { exact: true }).fill('Вера');
  await page.getByLabel('Фамилия').fill('Придуманная');
  await page.getByLabel('Телефон').fill(phone);
  await button('Получить код').tap();
  await shot('booking-contacts');
  await page.getByLabel('Код подтверждения').pressSequentially('0000');

  await expect(page.getByText('Вы записаны!')).toBeVisible();
  const bookedAt = new Date();
  await expect(page.getByText(`${day}, 12:00–13:00`)).toBeVisible();
  await shot('booked');

  // Занятое время пропало из календаря, админ видит клиента.
  await page.goto(calendarUrl);
  await days.last().tap();
  await expect(button('13:00')).toBeVisible();
  await expect(button('12:00')).toBeHidden();
  await page.goto('/admin');
  await expect(page.getByText('Вера Придуманная')).toBeVisible();
  await shot('admin-bookings');

  // Отмена возвращает место.
  await page.goto('/my');
  await button('Отменить запись').tap();
  await shot('cancel-confirm');
  await button('Да, отменить').tap();
  await expect(page.getByText('Отменена', { exact: true })).toBeVisible();
  await shot('cancelled');
  await page.goto(calendarUrl);
  await days.last().tap();
  await expect(button('12:00')).toBeVisible();

  // Вебхук о созданной записи дошёл до заглушки.
  await page.goto('/admin');
  await link('Вебхуки').tap();
  await expect(page.getByText('"bookingId"')).toBeVisible();
  const hours = [bookedAt, new Date()].map((moment) =>
    moment.toLocaleTimeString('ru-RU', { timeZone: 'Europe/Moscow', hour: '2-digit' }),
  );
  await expect(page.getByText(new RegExp(`Вебхук получен .+ (${hours.join('|')}):`))).toBeVisible();
  await shot('webhook');
});

test('демо-студия открывается с главной', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Попробовать на демо-студии' }).tap();
  await expect(page.getByRole('heading', { name: 'Демо-студия йоги' })).toBeVisible();
  await page.screenshot({ path: 'docs/screenshots/12-demo.png', fullPage: true });
});

test('у ссылок есть превью для мессенджеров', async ({ page }) => {
  const tag = (property: string) => page.locator(`meta[property="og:${property}"]`);

  await page.goto('/');
  await expect(tag('title')).toHaveAttribute('content', 'Запись клиентов по ссылке');
  await page.goto('/b/demo');
  await expect(tag('title')).toHaveAttribute('content', 'Демо-студия йоги');

  const image = (await tag('image').getAttribute('content'))!;
  expect((await page.request.get(image)).headers()['content-type']).toBe('image/png');
});

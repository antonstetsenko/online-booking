import { defineConfig } from '@playwright/test';

/** Проверяет уже запущенный сервис: сначала `docker compose up`, потом `npm run e2e`. */
export default defineConfig({
  testDir: 'e2e',
  use: {
    baseURL: process.env.PUBLIC_URL ?? 'http://localhost:3000',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'ru-RU',
    // Намеренно не Москва: время должно показываться в часовом поясе админа, а не браузера.
    timezoneId: 'Asia/Vladivostok',
  },
});

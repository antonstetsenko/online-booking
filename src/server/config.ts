import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.string(),
  PORT: z.coerce.number().int().default(3000),
  PUBLIC_URL: z.url().default('http://localhost:3000'),
  WEBHOOK_URL: z.url().optional(),
});

export function loadConfig(env: NodeJS.ProcessEnv) {
  // Docker Compose передаёт незаданные переменные пустыми строками.
  const filled = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ''));
  const { DATABASE_URL, PORT, PUBLIC_URL, WEBHOOK_URL } = envSchema.parse(filled);

  return {
    databaseUrl: DATABASE_URL,
    port: PORT,
    publicUrl: PUBLIC_URL.replace(/\/+$/, ''),
    // По умолчанию вебхуки идут в заглушку этого же приложения, но по настоящему HTTP.
    webhookUrl: WEBHOOK_URL ?? `http://127.0.0.1:${PORT}/api/webhook-stub`,
  };
}

import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt } from 'drizzle-orm';
import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { createMiddleware } from 'hono/factory';
import type { Database } from './db/index.ts';
import { admins, schedules, sessions } from './db/schema.ts';
import { ApiError } from './errors.ts';

const TEST_CODE = '0000';
const SESSION_DAYS = 30;

// Сессии админа и клиента независимы: в одном браузере можно быть и тем и другим,
// в том числе с одним и тем же телефоном, и вход в одной роли не выкидывает из второй.
const COOKIES = { admin: 'admin_session', client: 'client_session' } as const;
type Role = keyof typeof COOKIES;

/** Для настоящих СМС понадобятся ещё отправка кода и его хранение вместе с телефоном. */
export function checkCode(code: string) {
  if (code !== TEST_CODE) {
    throw new ApiError(400, 'wrong_code', `Неверный код. Тестовый код — ${TEST_CODE}`);
  }
}

// В базе лежит только хеш: утечка таблицы не даёт войти под чужим номером.
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export function createAuth(db: Database, secureCookies: boolean) {
  return {
    async signIn(c: Context, role: Role, phone: string) {
      const token = randomBytes(32).toString('base64url');
      const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
      await db.insert(sessions).values({ tokenHash: hashToken(token), role, phone, expiresAt });
      setCookie(c, COOKIES[role], token, {
        httpOnly: true,
        sameSite: 'Lax',
        secure: secureCookies,
        path: '/',
        expires: expiresAt,
      });
    },

    async signOut(c: Context, role: Role) {
      const token = deleteCookie(c, COOKIES[role], { path: '/' });
      if (token) await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
    },

    requireClient: createMiddleware<{ Variables: { phone: string } }>(async (c, next) => {
      const [session] = await db
        .select({ phone: sessions.phone })
        .from(sessions)
        .where(activeSession(c, 'client'));
      if (!session) throw unauthorized();
      c.set('phone', session.phone);
      await next();
    }),

    requireAdmin: createMiddleware<{
      Variables: {
        admin: typeof admins.$inferSelect;
        schedule: typeof schedules.$inferSelect | null;
      };
    }>(async (c, next) => {
      const [session] = await db
        .select({ admin: admins, schedule: schedules })
        .from(sessions)
        .innerJoin(admins, eq(admins.phone, sessions.phone))
        .leftJoin(schedules, eq(schedules.adminId, admins.id))
        .where(activeSession(c, 'admin'));
      if (!session) throw unauthorized();
      c.set('admin', session.admin);
      c.set('schedule', session.schedule);
      await next();
    }),
  };
}

const activeSession = (c: Context, role: Role) =>
  and(
    eq(sessions.tokenHash, hashToken(getCookie(c, COOKIES[role]) ?? '')),
    eq(sessions.role, role),
    gt(sessions.expiresAt, new Date()),
  );

const unauthorized = () => new ApiError(401, 'unauthorized', 'Войдите по номеру телефона');

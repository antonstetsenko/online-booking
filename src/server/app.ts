import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { DEFAULT_SCHEDULE } from '../shared/schedule.ts';
import { bookingSchema, loginSchema, registerSchema, scheduleSchema } from '../shared/schemas.ts';
import { displayName, findAdmin, registerAdmin, saveSchedule } from './admins.ts';
import { checkCode, createAuth } from './auth.ts';
import {
  bookingNotFound,
  cancelBooking,
  createBooking,
  getCalendar,
  listAdminBookings,
  listClientBookings,
} from './bookings.ts';
import type { Database } from './db/index.ts';
import { ApiError } from './errors.ts';
import { listReceivedWebhooks, receiveWebhook } from './webhook-stub.ts';
import { webhookPayloadSchema } from './webhooks.ts';

const json = <Schema extends z.ZodType>(schema: Schema) =>
  zValidator('json', schema, (result) => {
    if (result.success) return;
    throw new ApiError(400, 'invalid', result.error.issues[0]?.message ?? 'Проверьте данные');
  });

export function createApp({ db, publicUrl }: { db: Database; publicUrl: string }) {
  const auth = createAuth(db, publicUrl.startsWith('https://'));
  const calendarLink = (slug: string) => `${publicUrl}/b/${slug}`;

  const adminRoutes = new Hono()
    .post('/register', json(registerSchema), async (c) => {
      const input = c.req.valid('json');
      checkCode(input.code);
      const { phone } = await registerAdmin(db, input);
      await auth.signIn(c, 'admin', phone);
      return c.json({ ok: true }, 201);
    })
    .post('/login', json(loginSchema), async (c) => {
      const { phone, code } = c.req.valid('json');
      checkCode(code);
      await findAdmin(db, phone);
      await auth.signIn(c, 'admin', phone);
      return c.json({ ok: true });
    })
    .post('/logout', async (c) => {
      await auth.signOut(c, 'admin');
      return c.json({ ok: true });
    })
    .get('/me', auth.requireAdmin, (c) => {
      const { admin, schedule } = c.var;
      const { days, startHour, endHour, capacity, timeZone } = schedule ?? DEFAULT_SCHEDULE;
      return c.json({
        title: displayName(admin),
        schedule: { days, startHour, endHour, capacity, timeZone },
        link: schedule && calendarLink(schedule.slug),
      });
    })
    .put('/schedule', auth.requireAdmin, json(scheduleSchema), async (c) => {
      const { slug } = await saveSchedule(db, c.var.admin.id, c.req.valid('json'));
      return c.json({ link: calendarLink(slug) });
    })
    .get('/bookings', auth.requireAdmin, async (c) => {
      const { schedule } = c.var;
      return c.json(schedule ? await listAdminBookings(db, schedule) : []);
    })
    .get('/webhooks', auth.requireAdmin, async (c) =>
      c.json(await listReceivedWebhooks(db, c.var.admin.id)),
    );

  const clientRoutes = new Hono()
    .post('/login', json(loginSchema), async (c) => {
      const { phone, code } = c.req.valid('json');
      checkCode(code);
      await auth.signIn(c, 'client', phone);
      return c.json({ ok: true });
    })
    .post('/logout', async (c) => {
      await auth.signOut(c, 'client');
      return c.json({ ok: true });
    })
    .get('/bookings', auth.requireClient, async (c) =>
      c.json({ phone: c.var.phone, bookings: await listClientBookings(db, c.var.phone) }),
    )
    .post(
      '/bookings/:id/cancel',
      auth.requireClient,
      zValidator('param', z.object({ id: z.uuid() }), (result) => {
        if (!result.success) throw bookingNotFound();
      }),
      async (c) => {
        await cancelBooking(db, c.var.phone, c.req.valid('param').id);
        return c.json({ ok: true });
      },
    );

  const calendarRoutes = new Hono()
    .get('/:slug', async (c) => c.json(await getCalendar(db, c.req.param('slug'))))
    .post('/:slug/bookings', json(bookingSchema), async (c) => {
      const input = c.req.valid('json');
      checkCode(input.code);
      const booking = await createBooking(db, c.req.param('slug'), input);
      // Телефон только что подтверждён кодом, поэтому кабинет открывается без повторного входа.
      await auth.signIn(c, 'client', input.phone);
      return c.json(booking, 201);
    });

  const app = new Hono();
  app.use(bodyLimit({ maxSize: 64 * 1024 }));
  app.onError((error, c) => {
    if (error instanceof ApiError) {
      return c.json({ code: error.code, message: error.message }, error.status);
    }
    if (error instanceof HTTPException) {
      return c.json({ code: 'bad_request', message: 'Некорректный запрос' }, error.status);
    }
    console.error(error);
    return c.json({ code: 'internal', message: 'Что-то пошло не так. Попробуйте ещё раз' }, 500);
  });

  const routes = app
    .route('/api/admin', adminRoutes)
    .route('/api/client', clientRoutes)
    .route('/api/calendars', calendarRoutes)
    .post('/api/webhook-stub', json(webhookPayloadSchema), async (c) => {
      await receiveWebhook(db, c.req.valid('json'));
      return c.json({ ok: true });
    });
  app.all('/api/*', () => {
    throw new ApiError(404, 'not_found', 'Такого адреса нет');
  });
  return routes;
}

/** По этому типу клиент знает адреса, параметры и ответы API. */
export type AppType = ReturnType<typeof createApp>;

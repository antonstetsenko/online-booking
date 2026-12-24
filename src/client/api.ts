import { hc, type ClientResponse } from 'hono/client';
import { redirect } from 'react-router';
import type { AppType } from '../server/app.ts';

export const { api } = hc<AppType>('/');

export class RequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Возвращает тело успешного ответа, а любую неудачу превращает в RequestError с текстом для показа. */
export async function call<T>(request: Promise<ClientResponse<T, number, 'json'>>): Promise<T> {
  const response = await request.catch(() => {
    throw new RequestError(0, 'network', 'Нет связи с сервером. Попробуйте ещё раз');
  });
  const body = await response.json().catch(() => null);
  if (response.ok) return body as T;

  const { code, message } = (body ?? {}) as { code?: string; message?: string };
  throw new RequestError(
    response.status,
    code ?? 'unknown',
    message ?? 'Что-то пошло не так. Попробуйте ещё раз',
  );
}

export const isUnauthorized = (error: unknown) =>
  error instanceof RequestError && error.status === 401;

/** Для загрузчиков страниц админа: без входа отправляет на форму входа. */
export async function forAdmin<T>(request: Promise<T>): Promise<T> {
  try {
    return await request;
  } catch (error) {
    throw isUnauthorized(error) ? redirect('/login') : error;
  }
}

/** Данные вкладки кабинета вместе с названием бизнеса. Без расписания ведёт на его настройку. */
export async function loadCabinet<T>(request: Promise<T>) {
  const [me, data] = await forAdmin(Promise.all([call(api.admin.me.$get()), request]));
  if (!me.link) throw redirect('/admin/schedule');
  return { ...me, link: me.link, data };
}

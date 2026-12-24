import type { ContentfulStatusCode } from 'hono/utils/http-status';

/** Ожидаемая ошибка: её текст показывается пользователю как есть. */
export class ApiError extends Error {
  readonly status: ContentfulStatusCode;
  readonly code: string;

  constructor(status: ContentfulStatusCode, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

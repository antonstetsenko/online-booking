import { LogOut } from 'lucide-react';
import { useState } from 'react';
import { useLoaderData, useLocation, useRevalidator } from 'react-router';
import { formatPhone } from '../../shared/phone.ts';
import { TIME_ZONES } from '../../shared/schedule.ts';
import { loginSchema } from '../../shared/schemas.ts';
import { api, call, isUnauthorized } from '../api.ts';
import { ConfirmForm, phoneField } from '../ConfirmForm.tsx';
import { dateParts, formatDay, formatSlot } from '../format.ts';
import { headerAction, Page, Title } from '../layout.tsx';
import { Button, Card, Notice, TextLink } from '../ui.tsx';

/** null означает, что клиент ещё не вошёл. */
export async function myBookingsLoader() {
  try {
    return await call(api.client.bookings.$get());
  } catch (error) {
    if (isUnauthorized(error)) return null;
    throw error;
  }
}

type Booking = NonNullable<Awaited<ReturnType<typeof myBookingsLoader>>>['bookings'][number];

export function MyBookings() {
  const data = useLoaderData<typeof myBookingsLoader>();
  const { revalidate } = useRevalidator();
  // Из календаря сюда приходят с его адресом, чтобы «Назад» вернул к нему.
  const { bookedId, back = '/' } = (useLocation().state ?? {}) as {
    bookedId?: string;
    back?: string;
  };

  if (!data) {
    return (
      <Page area="client" back={back}>
        <Title note="Введите телефон, который указывали при записи.">Мои записи</Title>
        <Card>
          <ConfirmForm
            fields={[phoneField]}
            schema={loginSchema}
            submitLabel="Показать записи"
            onConfirm={async (json) => {
              await call(api.client.login.$post({ json }));
              await revalidate();
            }}
          />
        </Card>
        <p className="text-center text-sm text-slate-600">
          Принимаете клиентов? <TextLink to="/login">Войдите в кабинет бизнеса</TextLink>
        </p>
      </Page>
    );
  }

  const upcoming = data.bookings.filter(({ status }) => status === 'upcoming');
  const archive = data.bookings.filter(({ status }) => status !== 'upcoming').reverse();

  async function logout() {
    await call(api.client.logout.$post());
    await revalidate();
  }

  return (
    <Page
      area="client"
      back={back}
      action={
        <button type="button" className={headerAction} onClick={logout}>
          <LogOut className="size-4" aria-hidden /> Выйти
        </button>
      }
    >
      <Title note={formatPhone(data.phone)}>Мои записи</Title>
      {upcoming.some(({ id }) => id === bookedId) && (
        <Notice tone="success">
          <b>Вы записаны!</b> Здесь можно посмотреть или отменить запись.
        </Notice>
      )}

      {upcoming.length === 0 && (
        <Card title="Предстоящих записей нет">
          <p className="text-slate-600">
            Чтобы записаться, откройте ссылку, которую прислал мастер или студия.
          </p>
        </Card>
      )}
      {upcoming.map((booking) => (
        <Card key={booking.id}>
          <BookingInfo booking={booking} />
          <CancelButton id={booking.id} />
        </Card>
      ))}

      {archive.length > 0 && (
        <section className="mt-2 flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Прошедшие и отменённые</h2>
          {archive.map((booking) => (
            <Card key={booking.id}>
              <BookingInfo booking={booking} />
            </Card>
          ))}
        </section>
      )}
    </Page>
  );
}

function BookingInfo({ booking: { title, startsAt, timeZone, status } }: { booking: Booking }) {
  const { weekday, day, month } = dateParts(startsAt, timeZone);
  const isUpcoming = status === 'upcoming';
  return (
    <div className="flex items-center gap-4">
      <div
        aria-hidden
        className={`flex w-14 shrink-0 flex-col items-center rounded-xl py-2 text-xs ${isUpcoming ? 'bg-accent-soft text-accent-strong' : 'bg-slate-100 text-slate-600'}`}
      >
        {weekday}
        <span className="text-xl leading-6 font-bold">{day}</span>
        {month}
      </div>
      <div className={`min-w-0 ${isUpcoming ? '' : 'text-slate-600'}`}>
        <p className="text-lg font-semibold tabular-nums">
          <span className="sr-only">{formatDay(startsAt, timeZone)}, </span>
          {formatSlot(startsAt, timeZone)}
        </p>
        <p className="break-words">{title}</p>
        <p className="text-sm text-slate-600">
          {isUpcoming && `Время: ${TIME_ZONES[timeZone]}`}
          {status === 'cancelled' && 'Отменена'}
          {status === 'past' && 'Прошла'}
        </p>
      </div>
    </div>
  );
}

function CancelButton({ id }: { id: string }) {
  const { revalidate } = useRevalidator();
  const [isAsking, setAsking] = useState(false);
  const [isPending, setPending] = useState(false);
  const [failure, setFailure] = useState<string>();

  async function cancel() {
    setPending(true);
    try {
      await call(api.client.bookings[':id'].cancel.$post({ param: { id } }));
      await revalidate();
    } catch (error) {
      setFailure((error as Error).message);
    } finally {
      setPending(false);
    }
  }

  if (!isAsking) {
    return (
      <Button variant="quietDanger" onClick={() => setAsking(true)}>
        Отменить запись
      </Button>
    );
  }
  return (
    <>
      {/* Нажатая кнопка исчезла, поэтому фокус переходит на безопасный ответ. */}
      <p className="font-medium">Отменить эту запись?</p>
      {failure && <Notice tone="error">{failure}</Notice>}
      <div className="flex gap-2">
        <Button variant="danger" disabled={isPending} onClick={cancel}>
          {isPending ? 'Отменяем…' : 'Да, отменить'}
        </Button>
        <Button variant="secondary" autoFocus disabled={isPending} onClick={() => setAsking(false)}>
          Оставить
        </Button>
      </div>
    </>
  );
}

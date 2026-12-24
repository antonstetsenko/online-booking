import { CalendarCheck } from 'lucide-react';
import { useState } from 'react';
import {
  Link,
  useLoaderData,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
  type LoaderFunctionArgs,
  type ShouldRevalidateFunctionArgs,
} from 'react-router';
import { TIME_ZONES } from '../../shared/schedule.ts';
import { contactsSchema } from '../../shared/schemas.ts';
import { api, call, RequestError } from '../api.ts';
import { ConfirmForm, contactFields } from '../ConfirmForm.tsx';
import { dateParts, formatDay, formatPlaces, formatSlot, formatTime } from '../format.ts';
import { headerAction, Page, Steps, Title } from '../layout.tsx';
import { Card, Notice, TextLink } from '../ui.tsx';

export const calendarLoader = ({ params }: LoaderFunctionArgs) =>
  call(api.calendars[':slug'].$get({ param: { slug: params.slug! } }));

/** Свободные слоты перечитываем при каждом показе календаря, а при переходе к контактам — нет. */
export const calendarShouldRevalidate = ({ nextUrl }: ShouldRevalidateFunctionArgs) =>
  !nextUrl.searchParams.has('at');

// После этих отказов нужно выбрать другое время.
const SLOT_GONE = ['slot_full', 'slot_past', 'slot_closed'];

// Нажатая кнопка времени исчезает, и без этого фокус клавиатуры терялся бы.
const focusOnMount = (element: HTMLElement | null) => element?.focus();

export function Calendar() {
  const { title, timeZone, isGroup, days } = useLoaderData<typeof calendarLoader>();
  const { slug } = useParams();
  const calendarPath = `/b/${slug}`;
  const [search, setSearch] = useSearchParams();
  const refusal = (useLocation().state as { notice?: string } | null)?.notice;
  const navigate = useNavigate();
  const [date, setDate] = useState<string>();

  // Выбранное время живёт в адресе, поэтому кнопка «назад» на телефоне возвращает к календарю.
  const at = search.get('at');
  const slot = days.flatMap((day) => day.slots).find(({ startsAt }) => startsAt === at);
  const notice = refusal ?? (at && !slot && 'Это время уже недоступно. Выберите другое');

  return (
    <Page
      area="client"
      back={slot ? '.' : '/'}
      action={
        <Link to="/my" state={{ back: calendarPath }} className={headerAction}>
          <CalendarCheck className="size-4" aria-hidden /> Мои записи
        </Link>
      }
    >
      <Title note="Онлайн-запись на 60 минут">{title}</Title>
      <Steps names={['День и время', 'Контакты']} current={slot ? 1 : 0} />

      {!slot && (
        <>
          {notice && <Notice tone="error">{notice}</Notice>}
          <SlotPicker
            {...{ days, timeZone, isGroup, date }}
            onDateChange={setDate}
            onPick={(startsAt) => setSearch({ at: startsAt })}
          />
        </>
      )}

      {/* Форма не размонтируется, чтобы после смены времени контакты не пришлось вводить заново. */}
      <div hidden={!slot} className="flex flex-col gap-5">
        {slot && (
          <section
            ref={focusOnMount}
            tabIndex={-1}
            className="flex items-start justify-between gap-4 rounded-2xl border border-accent/25 bg-accent-soft p-4 sm:p-5"
          >
            <div>
              <p className="text-lg font-semibold first-letter:uppercase">
                {formatDay(slot.startsAt, timeZone)}
              </p>
              <p className="text-lg font-semibold">{formatSlot(slot.startsAt, timeZone)}</p>
              <p className="text-sm text-slate-600">Время: {TIME_ZONES[timeZone]}</p>
            </div>
            <TextLink to=".">Изменить</TextLink>
          </section>
        )}
        <Card title="Ваши контакты">
          <ConfirmForm
            fields={contactFields}
            schema={contactsSchema}
            submitLabel="Записаться"
            onConfirm={async (contacts) => {
              try {
                const { id } = await call(
                  api.calendars[':slug'].bookings.$post({
                    param: { slug: slug! },
                    json: { ...contacts, startsAt: slot!.startsAt },
                  }),
                );
                const state = { bookedId: id, back: calendarPath };
                await navigate('/my', { replace: true, state });
              } catch (error) {
                if (!(error instanceof RequestError && SLOT_GONE.includes(error.code))) throw error;
                await navigate('.', { replace: true, state: { notice: error.message } });
              }
            }}
          />
        </Card>
      </div>
    </Page>
  );
}

type CalendarData = Awaited<ReturnType<typeof calendarLoader>>;

function SlotPicker({
  days,
  timeZone,
  isGroup,
  date,
  onDateChange,
  onPick,
}: Pick<CalendarData, 'days' | 'timeZone' | 'isGroup'> & {
  date?: string;
  onDateChange: (date: string) => void;
  onPick: (startsAt: string) => void;
}) {
  const openDays = days.filter((day) => day.slots.length > 0);
  const selected = openDays.find((day) => day.date === date) ?? openDays[0];

  if (!selected) {
    return (
      <Card title="Свободного времени нет">
        <p className="text-slate-600">На ближайшие 14 дней всё занято. Загляните позже.</p>
      </Card>
    );
  }

  return (
    <>
      <Card title="Выберите день">
        <div className="grid grid-cols-7 gap-1.5">
          {days.map((day) => {
            const { weekday, day: number, month } = dateParts(day.date, 'UTC');
            return (
              <button
                key={day.date}
                type="button"
                aria-label={formatDay(day.date, 'UTC')}
                aria-pressed={day === selected}
                disabled={day.slots.length === 0}
                onClick={() => onDateChange(day.date)}
                className="flex h-18 flex-col items-center justify-center rounded-xl border border-slate-300 bg-white hover:border-accent disabled:border-transparent disabled:text-slate-400 aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-white"
              >
                <span className="text-xs">{weekday}</span>
                <span className="text-lg leading-6 font-semibold">{number}</span>
                <span className="text-xs">{month}</span>
              </button>
            );
          })}
        </div>
      </Card>

      <Card title="Выберите время">
        <div className="-mt-3 text-slate-600">
          <p className="first-letter:uppercase">{formatDay(selected.date, 'UTC')}</p>
          <p className="text-sm">Время: {TIME_ZONES[timeZone]}</p>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {selected.slots.map(({ startsAt, freePlaces }) => (
            <button
              key={startsAt}
              type="button"
              onClick={() => onPick(startsAt)}
              className="flex min-h-14 flex-col items-center justify-center rounded-xl border border-slate-300 bg-white font-semibold tabular-nums hover:border-accent hover:bg-accent-soft"
            >
              {formatTime(startsAt, timeZone)}
              {isGroup && (
                <span className="text-xs font-normal text-slate-600">
                  {formatPlaces(freePlaces)}
                </span>
              )}
            </button>
          ))}
        </div>
      </Card>
    </>
  );
}

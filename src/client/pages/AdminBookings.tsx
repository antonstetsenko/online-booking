import { Check, Copy, ExternalLink } from 'lucide-react';
import { useRef, useState } from 'react';
import { useLoaderData, useLocation } from 'react-router';
import { formatPhone } from '../../shared/phone.ts';
import { api, call, loadCabinet } from '../api.ts';
import { formatDay, formatTime } from '../format.ts';
import { CabinetPage } from '../layout.tsx';
import { Button, buttonStyles, Card, Notice } from '../ui.tsx';
import { useLiveData } from '../useLiveData.ts';

const loadBookings = () => call(api.admin.bookings.$get());

export const adminBookingsLoader = () => loadCabinet(loadBookings());

export function AdminBookings() {
  const { title, link, schedule, data } = useLoaderData<typeof adminBookingsLoader>();
  const { capacity, timeZone } = schedule;
  const bookings = useLiveData(data, loadBookings);
  const isNew = (useLocation().state as { isNew?: boolean } | null)?.isNew;

  return (
    <CabinetPage business={title} back="/">
      {isNew && (
        <Notice tone="success">
          <b>Всё готово!</b> Осталось отправить ссылку клиентам.
        </Notice>
      )}
      <ShareLink link={link} />

      <Card title="Кто записался">
        {bookings.length === 0 && (
          <p className="text-slate-600">Пока никто. Новые записи появятся здесь сами.</p>
        )}
        {groupBy(bookings, ({ startsAt }) => formatDay(startsAt, timeZone)).map(([day, daily]) => (
          <section key={day}>
            <h3 className="text-sm font-semibold text-accent first-letter:uppercase">{day}</h3>
            {groupBy(daily, ({ startsAt }) => startsAt).map(([startsAt, clients]) => (
              <div
                key={startsAt}
                className="flex gap-4 border-b border-slate-200 py-3 last:border-0"
              >
                <div className="w-16 shrink-0">
                  <p className="font-semibold tabular-nums">{formatTime(startsAt, timeZone)}</p>
                  {capacity > 1 && clients.length <= capacity && (
                    <p className="text-sm text-slate-600">
                      {clients.length} из {capacity}
                    </p>
                  )}
                </div>
                <ul className="flex min-w-0 flex-col gap-2">
                  {clients.map(({ id, firstName, lastName, phone }) => (
                    <li key={id}>
                      <p className="break-words">
                        {firstName} {lastName}
                      </p>
                      <a href={`tel:${phone}`} className="text-sm text-accent hover:underline">
                        {formatPhone(phone)}
                      </a>
                    </li>
                  ))}
                  {clients.length > capacity && (
                    <li className="text-sm text-slate-600">Записались, пока лимит был больше.</li>
                  )}
                </ul>
              </div>
            ))}
          </section>
        ))}
      </Card>
    </CabinetPage>
  );
}

// Map.groupBy появился только в Safari 17.4, а админы бывают и со старыми айфонами.
function groupBy<T>(items: T[], getKey: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = getKey(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups];
}

function ShareLink({ link }: { link: string }) {
  const text = useRef<HTMLParagraphElement>(null);
  const [isCopied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // Без https браузер не даёт доступ к буферу обмена, поэтому копируем выделением.
      getSelection()?.selectAllChildren(text.current!);
      document.execCommand('copy');
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-accent/25 bg-accent-soft p-4 sm:p-5">
      <div>
        <h2 className="text-lg font-semibold">Ссылка для записи</h2>
        <p className="text-slate-600">Отправьте её клиентам, время они выберут сами.</p>
      </div>
      <p ref={text} className="rounded-xl bg-white px-4 py-3 font-medium break-all">
        {link}
      </p>
      <Button onClick={copy}>
        {isCopied ? (
          <Check className="size-5" aria-hidden />
        ) : (
          <Copy className="size-5" aria-hidden />
        )}
        {isCopied ? 'Скопировано' : 'Скопировать ссылку'}
      </Button>
      {/* Новая вкладка: кабинет остаётся открытым, и в нём видно, как появляется запись. */}
      <a href={link} target="_blank" rel="noreferrer" className={buttonStyles.secondary}>
        Открыть как клиент
        <ExternalLink className="size-4" aria-hidden />
      </a>
    </section>
  );
}

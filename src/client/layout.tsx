import { ArrowLeft, CalendarClock, Check, LogOut, Users, Webhook } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router';
import { api, call } from './api.ts';

/** Две части сервиса. Подпись в шапке и цвет (он задан в styles.css) подсказывают, где ты сейчас. */
const AREAS = { business: 'для бизнеса', client: 'для клиентов' };

// На экранах уже 360 px значки прячутся, чтобы хватило места подписям.
const narrowIcons = 'max-[22.5rem]:[&>svg]:hidden';

export const headerAction = `-mr-2 flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-700 hover:text-accent ${narrowIcons}`;

export function Page({
  area,
  back,
  action,
  isWide,
  children,
}: {
  area?: keyof typeof AREAS;
  /** Куда ведёт «Назад»: на уровень выше. Адрес постоянный, поэтому кнопка работает и на странице, открытой по прямой ссылке. */
  back?: string;
  action?: ReactNode;
  isWide?: boolean;
  children: ReactNode;
}) {
  const width = isWide ? 'max-w-3xl' : 'max-w-lg';
  return (
    <div data-area={area}>
      <header className="border-b border-slate-200 bg-white">
        <div className={`mx-auto flex h-16 items-center justify-between gap-3 px-4 ${width}`}>
          <Link to="/" className="flex items-center gap-2.5 rounded-lg">
            <img src="/logo.svg" alt="" width={36} height={36} />
            <span className="leading-tight font-bold whitespace-nowrap">
              Онлайн-запись
              {area && <span className="block text-sm font-medium text-accent">{AREAS[area]}</span>}
            </span>
          </Link>
          {action}
        </div>
      </header>
      <main className={`mx-auto flex flex-col gap-5 px-4 pt-4 pb-6 ${width}`}>
        {back && (
          <Link
            to={back}
            className="flex min-h-11 items-center gap-2 self-start rounded-xl border border-slate-300 bg-white pr-4 pl-3 text-sm font-semibold text-slate-700 hover:border-accent hover:text-accent"
          >
            <ArrowLeft className="size-4" aria-hidden /> Назад
          </Link>
        )}
        {children}
      </main>
    </div>
  );
}

export function Title({ children, note }: { children: string; note?: ReactNode }) {
  useEffect(() => {
    document.title = `${children} — Онлайн-запись`;
  }, [children]);
  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight break-words">{children}</h1>
      {note && <p className="mt-1 text-slate-600">{note}</p>}
    </div>
  );
}

/** Путь админа от регистрации до готовой ссылки. */
export const ONBOARDING = ['Регистрация', 'Расписание', 'Ссылка'];

/** Полоса шагов: где ты сейчас и сколько осталось. */
export const Steps = ({ names, current }: { names: string[]; current: number }) => (
  <ol className="flex gap-2 text-sm whitespace-nowrap max-[22.5rem]:text-xs">
    {names.map((name, index) => (
      <li
        key={name}
        aria-current={index === current ? 'step' : undefined}
        className={`flex-1 ${index > current ? 'text-slate-500' : 'text-accent'} ${index === current ? 'font-semibold' : ''}`}
      >
        <span
          className={`mb-1.5 block h-1.5 rounded-full ${index > current ? 'bg-slate-200' : 'bg-accent'}`}
        />
        <span className="flex items-center gap-1">
          {index < current && <Check className="size-4" aria-label="Готово:" />}
          {index < current ? name : `${index + 1}. ${name}`}
        </span>
      </li>
    ))}
  </ol>
);

const TABS = [
  { to: '/admin', name: 'Записи', Icon: Users },
  { to: '/admin/schedule', name: 'Расписание', Icon: CalendarClock },
  { to: '/admin/webhooks', name: 'Вебхуки', Icon: Webhook },
];

/** Страница кабинета: название бизнеса, вкладки и выход. */
export function CabinetPage({
  business,
  back,
  children,
}: {
  business: string;
  back: string;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  async function logout() {
    await call(api.admin.logout.$post());
    await navigate('/');
  }

  return (
    <Page
      area="business"
      back={back}
      action={
        <button type="button" className={headerAction} onClick={logout}>
          <LogOut className="size-4" aria-hidden /> Выйти
        </button>
      }
    >
      <Title>{business}</Title>
      <nav aria-label="Разделы кабинета" className="flex gap-1 rounded-2xl bg-slate-200/70 p-1">
        {TABS.map(({ to, name, Icon }) => (
          <NavLink
            key={to}
            to={to}
            end
            className={`flex min-h-11 flex-auto items-center justify-center gap-1.5 rounded-xl text-sm font-medium text-slate-700 hover:text-accent aria-[current=page]:bg-white aria-[current=page]:text-accent aria-[current=page]:shadow-sm ${narrowIcons}`}
          >
            <Icon className="size-4 shrink-0" aria-hidden /> {name}
          </NavLink>
        ))}
      </nav>
      {children}
    </Page>
  );
}

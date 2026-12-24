import { CalendarCheck, Store, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Page, Title } from '../layout.tsx';
import { ButtonLink } from '../ui.tsx';

export const Home = () => (
  <Page isWide>
    <Title note="Бизнес отправляет ссылку на своё расписание, а клиенты сами выбирают удобное время.">
      Запись клиентов по ссылке
    </Title>
    <div className="grid gap-4 md:grid-cols-2">
      <RoleCard
        area="business"
        Icon={Store}
        label="Для бизнеса"
        title="Я принимаю клиентов"
        text="Зарегистрируйтесь, проверьте готовое расписание и отправьте клиентам ссылку."
      >
        <ButtonLink to="/register">Зарегистрироваться</ButtonLink>
        <ButtonLink to="/admin" variant="secondary">
          Войти в кабинет
        </ButtonLink>
      </RoleCard>
      <RoleCard
        area="client"
        Icon={CalendarCheck}
        label="Для клиентов"
        title="Я записываюсь"
        text="Откройте ссылку от мастера или студии и выберите время. Регистрация не нужна."
      >
        <ButtonLink to="/my">Мои записи</ButtonLink>
        <ButtonLink to="/b/demo" variant="secondary">
          Попробовать на демо-студии
        </ButtonLink>
      </RoleCard>
    </div>
    <p className="text-center text-sm text-slate-600">Демо-студия и её клиенты выдуманы.</p>
  </Page>
);

const RoleCard = ({
  area,
  Icon,
  label,
  title,
  text,
  children,
}: {
  area: 'business' | 'client';
  Icon: LucideIcon;
  label: string;
  title: string;
  text: string;
  children: ReactNode;
}) => (
  <section
    data-area={area}
    className="flex flex-col gap-4 rounded-2xl border border-t-4 border-slate-200 border-t-accent bg-white p-5"
  >
    <div className="flex items-center gap-3">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
        <Icon aria-hidden />
      </span>
      <div>
        <p className="text-sm font-semibold text-accent">{label}</p>
        <h2 className="text-lg leading-6 font-semibold">{title}</h2>
      </div>
    </div>
    <p className="text-slate-600">{text}</p>
    <div className="mt-auto flex flex-col gap-2">{children}</div>
  </section>
);

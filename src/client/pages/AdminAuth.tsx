import { useNavigate } from 'react-router';
import { loginSchema, registerSchema } from '../../shared/schemas.ts';
import { api, call } from '../api.ts';
import { ConfirmForm, contactFields, phoneField } from '../ConfirmForm.tsx';
import { ONBOARDING, Page, Steps, Title } from '../layout.tsx';
import { Card, TextLink } from '../ui.tsx';

export function Register() {
  const navigate = useNavigate();
  return (
    <Page area="business" back="/">
      <Steps names={ONBOARDING} current={0} />
      <Title note="Создайте кабинет, чтобы принимать записи.">Регистрация бизнеса</Title>
      <Card>
        <ConfirmForm
          fields={[
            ...contactFields,
            {
              name: 'businessName',
              label: 'Название бизнеса (необязательно)',
              autoComplete: 'organization',
              hint: 'Его увидят клиенты. Без названия покажем ваше имя.',
            },
          ]}
          schema={registerSchema}
          submitLabel="Зарегистрироваться"
          onConfirm={async (json) => {
            await call(api.admin.register.$post({ json }));
            await navigate('/admin/schedule', { replace: true });
          }}
        />
      </Card>
      <p className="text-center">
        Уже есть кабинет? <TextLink to="/login">Войти</TextLink>
      </p>
    </Page>
  );
}

export function Login() {
  const navigate = useNavigate();
  return (
    <Page area="business" back="/">
      <Title note="Расписание, ссылка для клиентов и список записей.">Вход в кабинет бизнеса</Title>
      <Card>
        <ConfirmForm
          fields={[phoneField]}
          schema={loginSchema}
          submitLabel="Войти"
          onConfirm={async (json) => {
            await call(api.admin.login.$post({ json }));
            await navigate('/admin', { replace: true });
          }}
        />
      </Card>
      <p className="text-center">
        Ещё нет кабинета? <TextLink to="/register">Зарегистрироваться</TextLink>
      </p>
      <p className="text-center text-sm text-slate-600">
        Вы клиент? Откройте <TextLink to="/my">«Мои записи»</TextLink>
      </p>
    </Page>
  );
}

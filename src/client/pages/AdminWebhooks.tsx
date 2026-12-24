import { useLoaderData } from 'react-router';
import { api, call, loadCabinet } from '../api.ts';
import { formatMoment } from '../format.ts';
import { CabinetPage } from '../layout.tsx';
import { Card } from '../ui.tsx';
import { useLiveData } from '../useLiveData.ts';

const loadWebhooks = () => call(api.admin.webhooks.$get());

export const adminWebhooksLoader = () => loadCabinet(loadWebhooks());

export function AdminWebhooks() {
  const { title, data } = useLoaderData<typeof adminWebhooksLoader>();
  const webhooks = useLiveData(data, loadWebhooks);

  return (
    <CabinetPage business={title} back="/admin">
      <p className="text-slate-600">
        О каждой новой записи сервис сообщает внешней системе. Пока её адрес не указан в
        WEBHOOK_URL, вебхуки получает встроенная заглушка. Здесь видно, что к ней пришло.
      </p>
      {webhooks.length === 0 && (
        <Card title="Пока ничего не пришло">
          <p className="text-slate-600">
            Вебхук появится через секунду-другую после того, как запишется клиент.
          </p>
        </Card>
      )}
      {webhooks.map(({ id, receivedAt, payload }) => (
        <Card key={id} title="Новая запись">
          <p className="text-sm text-slate-600">
            Вебхук получен {formatMoment(receivedAt, payload.timeZone)}
          </p>
          <pre
            translate="no"
            className="rounded-xl bg-slate-100 p-3 text-xs break-all whitespace-pre-wrap"
          >
            {JSON.stringify(payload, null, 2)}
          </pre>
        </Card>
      ))}
    </CabinetPage>
  );
}

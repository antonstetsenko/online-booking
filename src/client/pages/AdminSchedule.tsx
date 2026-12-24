import { useState, type SubmitEvent } from 'react';
import { useLoaderData, useNavigate } from 'react-router';
import { MAX_CAPACITY, TIME_ZONES, type Schedule, type TimeZone } from '../../shared/schedule.ts';
import { scheduleSchema } from '../../shared/schemas.ts';
import { api, call, forAdmin } from '../api.ts';
import { fieldErrors, focusInvalid } from '../ConfirmForm.tsx';
import { CabinetPage, ONBOARDING, Page, Steps, Title } from '../layout.tsx';
import { Button, Card, controlStyle, Notice, TextField } from '../ui.tsx';

const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const DEFAULT_GROUP_SIZE = 10;

export const adminScheduleLoader = () => forAdmin(call(api.admin.me.$get()));

/** Второй шаг после регистрации, а потом — вкладка кабинета с той же формой. */
export function AdminSchedule() {
  const { title, schedule, link } = useLoaderData<typeof adminScheduleLoader>();
  if (link) {
    return (
      <CabinetPage business={title} back="/admin">
        <ScheduleForm saved={schedule} />
      </CabinetPage>
    );
  }
  return (
    <Page area="business" back="/">
      <Steps names={ONBOARDING} current={1} />
      <Title note="Всё уже заполнено, измените только то, что нужно.">Расписание</Title>
      <ScheduleForm saved={schedule} isNew />
    </Page>
  );
}

function ScheduleForm({ saved, isNew }: { saved: Schedule; isNew?: boolean }) {
  const navigate = useNavigate();
  const [schedule, setSchedule] = useState(saved);
  const [isGroup, setGroup] = useState(saved.capacity > 1);
  const [groupSize, setGroupSize] = useState(
    String(saved.capacity > 1 ? saved.capacity : DEFAULT_GROUP_SIZE),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<'editing' | 'saving' | 'saved'>('editing');

  const change = (part: Partial<Schedule>) => setSchedule({ ...schedule, ...part });

  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const capacity = isGroup ? Number(groupSize) : 1;
    const parsed = scheduleSchema.safeParse({ ...schedule, capacity });
    const invalid = fieldErrors(parsed.error);
    if (isGroup && (invalid.capacity || capacity < 2)) {
      invalid.capacity = `Введите целое число от 2 до ${MAX_CAPACITY}`;
    }
    setErrors(invalid);
    if (!parsed.success || Object.keys(invalid).length > 0) {
      return focusInvalid(event.currentTarget, invalid);
    }

    setStatus('saving');
    try {
      await call(api.admin.schedule.$put({ json: parsed.data }));
      if (isNew) await navigate('/admin', { state: { isNew } });
      // Если форму успели изменить, пока шёл запрос, сохранено уже не то, что на экране.
      setStatus((current) => (current === 'saving' ? 'saved' : current));
    } catch (error) {
      setErrors({ form: (error as Error).message });
      setStatus('editing');
    }
  }

  return (
    <form
      noValidate
      onSubmit={save}
      onChange={() => setStatus('editing')}
      className="flex flex-col gap-4"
    >
      <Card>
        <fieldset>
          <legend className="mb-3 text-lg font-semibold">Рабочие дни</legend>
          <div className="grid grid-cols-7 gap-1.5">
            {WEEKDAYS.map((name, index) => {
              const day = index + 1;
              return (
                <label
                  key={day}
                  className="flex h-12 items-center justify-center rounded-xl border border-slate-300 hover:border-accent has-checked:border-accent has-checked:bg-accent has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
                >
                  <input
                    type="checkbox"
                    name="days"
                    className="sr-only"
                    checked={schedule.days.includes(day)}
                    onChange={(event) =>
                      change({
                        days: event.target.checked
                          ? [...schedule.days, day]
                          : schedule.days.filter((other) => other !== day),
                      })
                    }
                  />
                  {name}
                </label>
              );
            })}
          </div>
        </fieldset>
        {errors.days && <Notice tone="error">{errors.days}</Notice>}
      </Card>

      <Card title="Часы работы">
        <div className="flex items-center gap-3">
          <HourSelect
            label="Начало"
            value={schedule.startHour}
            from={0}
            to={23}
            onChange={(startHour) =>
              change({ startHour, endHour: Math.max(schedule.endHour, startHour + 1) })
            }
          />
          <span aria-hidden>—</span>
          <HourSelect
            label="Конец"
            value={schedule.endHour}
            from={schedule.startHour + 1}
            to={24}
            onChange={(endHour) => change({ endHour })}
          />
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Часовой пояс</span>
          <select
            className={controlStyle}
            value={schedule.timeZone}
            onChange={(event) => change({ timeZone: event.target.value as TimeZone })}
          >
            {Object.entries(TIME_ZONES).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </Card>

      <Card>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-3 text-lg font-semibold">Формат записи</legend>
          <FormatOption
            name="Индивидуальный"
            description="Один клиент на одно время"
            checked={!isGroup}
            onSelect={() => setGroup(false)}
          />
          <FormatOption
            name="Групповой"
            description="Несколько клиентов на одно время"
            checked={isGroup}
            onSelect={() => setGroup(true)}
          />
        </fieldset>
        {isGroup && (
          <TextField
            name="capacity"
            label="Максимум участников"
            inputMode="numeric"
            autoComplete="off"
            value={groupSize}
            onChange={(event) => setGroupSize(event.target.value)}
            error={errors.capacity}
          />
        )}
      </Card>

      {errors.form && <Notice tone="error">{errors.form}</Notice>}
      {status === 'saved' && (
        <Notice tone="success">
          <b>Сохранено.</b> Новые записи пойдут по этому расписанию, прежние останутся в силе.
        </Notice>
      )}
      <Button type="submit" disabled={status === 'saving'}>
        {status === 'saving' ? 'Сохраняем…' : isNew ? 'Сохранить и получить ссылку' : 'Сохранить'}
      </Button>
    </form>
  );
}

function HourSelect({
  label,
  value,
  from,
  to,
  onChange,
}: {
  label: string;
  value: number;
  from: number;
  to: number;
  onChange: (hour: number) => void;
}) {
  const hours = Array.from({ length: to - from + 1 }, (_, index) => from + index);
  return (
    <select
      aria-label={label}
      className={controlStyle}
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
    >
      {hours.map((hour) => (
        <option key={hour} value={hour}>
          {String(hour).padStart(2, '0')}:00
        </option>
      ))}
    </select>
  );
}

const FormatOption = ({
  name,
  description,
  checked,
  onSelect,
}: {
  name: string;
  description: string;
  checked: boolean;
  onSelect: () => void;
}) => (
  <label className="flex items-center gap-3 rounded-xl border border-slate-300 p-3 hover:border-accent has-checked:border-accent has-checked:bg-accent-soft">
    <input
      type="radio"
      name="format"
      className="size-5 shrink-0 accent-accent"
      checked={checked}
      onChange={onSelect}
    />
    <span>
      <span className="block font-medium">{name}</span>
      <span className="block text-sm text-slate-600">{description}</span>
    </span>
  </label>
);

import { useState, type SubmitEvent } from 'react';
import type { z } from 'zod';
import { Button, Notice, TextField, type TextFieldProps } from './ui.tsx';

export const phoneField: TextFieldProps = {
  name: 'phone',
  label: 'Телефон',
  type: 'tel',
  autoComplete: 'tel',
  placeholder: '+7 000 123-45-67',
};
export const contactFields: TextFieldProps[] = [
  { name: 'firstName', label: 'Имя', autoComplete: 'given-name' },
  { name: 'lastName', label: 'Фамилия', autoComplete: 'family-name' },
  // Код у всех один, поэтому под любым номером может войти кто угодно.
  { ...phoneField, hint: 'Сервис тестовый: имя и номер лучше выдумать.' },
];

/** Первая ошибка каждого поля: { phone: 'Проверьте номер телефона' }. */
export function fieldErrors(error?: z.ZodError) {
  const errors: Record<string, string> = {};
  for (const issue of error?.issues ?? []) errors[String(issue.path[0])] ??= issue.message;
  return errors;
}

/** Ставит фокус на первое поле с ошибкой: на телефоне оно может быть за краем экрана. */
export function focusInvalid(form: HTMLFormElement, errors: Record<string, string>) {
  const [name] = Object.keys(errors);
  form.querySelector<HTMLElement>(`[name="${name}"]`)?.focus();
}

/**
 * Форма, которую подтверждают кодом: регистрация, вход и запись. Код спрашиваем на том же экране,
 * после проверки остальных полей, и отправляем сразу, как только введена последняя цифра.
 */
export function ConfirmForm<Values>({
  fields,
  schema,
  submitLabel,
  onConfirm,
}: {
  fields: TextFieldProps[];
  schema: z.ZodType<Values>;
  submitLabel: string;
  onConfirm: (values: Values) => Promise<unknown>;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string>();
  const [isCodeShown, setCodeShown] = useState(false);
  const [isPending, setPending] = useState(false);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;

    const form = event.currentTarget;
    const values = schema.safeParse({ code: '', ...Object.fromEntries(new FormData(form)) });
    const invalid = fieldErrors(values.error);
    if (!isCodeShown) delete invalid.code;
    setErrors(invalid);
    setFailure(undefined);

    if (Object.keys(invalid).length > 0) return focusInvalid(form, invalid);
    if (!isCodeShown || !values.success) return setCodeShown(true);

    setPending(true);
    try {
      await onConfirm(values.data);
    } catch (error) {
      setFailure((error as Error).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      {fields.map((field) => (
        <TextField key={field.name} error={errors[field.name]} {...field} />
      ))}
      {isCodeShown && (
        <TextField
          name="code"
          label="Код подтверждения"
          hint={
            <>
              СМС не отправляем. Тестовый код: <b>0000</b>
            </>
          }
          error={errors.code}
          inputMode="numeric"
          autoComplete="one-time-code"
          spellCheck={false}
          maxLength={4}
          autoFocus
          onChange={(event) => {
            const { value, form } = event.currentTarget;
            if (/^\d{4}$/.test(value)) form?.requestSubmit();
          }}
        />
      )}
      {failure && <Notice tone="error">{failure}</Notice>}
      <Button type="submit" disabled={isPending}>
        {isPending ? 'Отправляем…' : isCodeShown ? submitLabel : 'Получить код'}
      </Button>
    </form>
  );
}

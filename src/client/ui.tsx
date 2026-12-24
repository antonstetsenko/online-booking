import { CircleAlert, CircleCheck } from 'lucide-react';
import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';

const buttonBase =
  'flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-2 text-base font-semibold transition-colors disabled:opacity-50';

/** Главное действие на экране одно, остальные выглядят тише. */
export const buttonStyles = {
  primary: `${buttonBase} bg-accent text-white hover:bg-accent-strong`,
  secondary: `${buttonBase} border border-slate-300 bg-white hover:border-accent hover:text-accent`,
  danger: `${buttonBase} bg-red-700 text-white hover:bg-red-800`,
  quietDanger: `${buttonBase} border border-slate-300 bg-white text-red-700 hover:border-red-700 hover:bg-red-50`,
};
type Variant = { variant?: keyof typeof buttonStyles };

export const Button = ({
  variant = 'primary',
  ...props
}: Variant & ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" className={buttonStyles[variant]} {...props} />
);

export const ButtonLink = ({ variant = 'primary', ...props }: Variant & LinkProps) => (
  <Link className={buttonStyles[variant]} {...props} />
);

export const TextLink = (props: LinkProps) => (
  <Link
    className="font-medium text-accent underline underline-offset-4 hover:text-accent-strong"
    {...props}
  />
);

export const Card = ({ title, children }: { title?: ReactNode; children: ReactNode }) => (
  <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
    {title && <h2 className="text-lg font-semibold">{title}</h2>}
    {children}
  </section>
);

export function Notice({ tone, children }: { tone: 'error' | 'success'; children: ReactNode }) {
  const Icon = tone === 'error' ? CircleAlert : CircleCheck;
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex gap-3 rounded-2xl border p-4 ${tone === 'error' ? 'border-red-200 bg-red-50 text-red-800' : 'border-accent/25 bg-accent-soft text-accent-strong'}`}
    >
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  );
}

export const controlStyle =
  'h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 placeholder:text-slate-500 hover:border-slate-400 aria-invalid:border-red-600';

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  name: string;
  label: string;
  hint?: ReactNode;
  error?: string;
}

export function TextField({ label, hint, error, ...input }: TextFieldProps) {
  const id = useId();
  const comment = error ?? hint;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        className={controlStyle}
        aria-invalid={error ? true : undefined}
        aria-describedby={comment ? `${id}-comment` : undefined}
        {...input}
      />
      {comment && (
        <p
          id={`${id}-comment`}
          role={error ? 'alert' : undefined}
          className={`text-sm ${error ? 'text-red-700' : 'text-slate-600'}`}
        >
          {comment}
        </p>
      )}
    </div>
  );
}

import { useId, type ComponentProps, type ReactNode } from 'react';

interface FieldChrome {
  label: ReactNode;
  hint?: ReactNode;
  /** When set, the control is marked invalid and the message is announced with it. */
  error?: string | undefined;
}

const controlBase =
  'w-full rounded-md border bg-paper px-3 py-2 text-ink transition-colors duration-150 ease-out ' +
  'hover:border-ink-muted focus-visible:border-ink';

function useFieldIds(hint: ReactNode, error: string | undefined) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');
  return { id, hintId, errorId, describedBy: describedBy || undefined };
}

function Chrome({
  id,
  hintId,
  errorId,
  label,
  hint,
  error,
  children,
}: FieldChrome & { id: string; hintId: string; errorId: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      {hint ? (
        <p id={hintId} className="text-sm text-ink-muted">
          {hint}
        </p>
      ) : null}
      {children}
      {error ? (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function TextField({
  label,
  hint,
  error,
  className = '',
  ...rest
}: FieldChrome & Omit<ComponentProps<'input'>, 'id'>) {
  const ids = useFieldIds(hint, error);
  return (
    <Chrome {...ids} label={label} hint={hint} error={error}>
      <input
        id={ids.id}
        aria-invalid={error ? true : undefined}
        aria-describedby={ids.describedBy}
        className={`${controlBase} ${error ? 'border-danger' : 'border-hairline'} ${className}`}
        {...rest}
      />
    </Chrome>
  );
}

export function TextArea({
  label,
  hint,
  error,
  className = '',
  ...rest
}: FieldChrome & Omit<ComponentProps<'textarea'>, 'id'>) {
  const ids = useFieldIds(hint, error);
  return (
    <Chrome {...ids} label={label} hint={hint} error={error}>
      <textarea
        id={ids.id}
        aria-invalid={error ? true : undefined}
        aria-describedby={ids.describedBy}
        className={`${controlBase} resize-y ${error ? 'border-danger' : 'border-hairline'} ${className}`}
        {...rest}
      />
    </Chrome>
  );
}

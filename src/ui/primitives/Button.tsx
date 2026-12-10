import type { ComponentProps } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet';

const base =
  'inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium ' +
  'transition-colors duration-150 ease-out disabled:cursor-not-allowed disabled:opacity-50';

export const buttonClasses: Record<ButtonVariant, string> = {
  primary: `${base} px-4 py-2 bg-accent text-accent-ink hover:bg-accent-strong`,
  secondary: `${base} px-4 py-2 border border-hairline text-ink hover:bg-paper-raised`,
  quiet: `${base} px-2 py-1 text-ink-muted hover:text-ink underline-offset-4 hover:underline`,
};

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant;
}

export function Button({
  variant = 'secondary',
  className = '',
  type = 'button',
  ...rest
}: ButtonProps) {
  return <button type={type} className={`${buttonClasses[variant]} ${className}`} {...rest} />;
}

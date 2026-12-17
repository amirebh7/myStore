import * as React from 'react';
import { cn } from '@/lib/utils';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = 'text', ...props }, ref) => (
    <input
      ref={ref}
      type={type}
      className={cn(
        'flex min-h-11 w-full rounded-xl border border-brand-border-strong bg-brand-surface px-3.5 py-2 text-sm text-brand-ink shadow-sm transition-colors placeholder:text-brand-ink-muted focus-visible:border-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/20 disabled:cursor-not-allowed disabled:bg-brand-surface-subtle disabled:opacity-70',
        className
      )}
      {...props}
    />
  )
);
Input.displayName = 'Input';

export { Input };

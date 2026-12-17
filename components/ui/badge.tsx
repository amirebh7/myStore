import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva('inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-5 transition-colors', {
  variants: {
    variant: {
      primary: 'border-transparent bg-brand-primary-soft text-brand-primary',
      secondary: 'border-brand-border bg-brand-surface-subtle text-brand-ink-secondary',
      success: 'border-brand-success-border bg-brand-success-soft text-brand-success',
      warning: 'border-brand-warning-border bg-brand-warning-soft text-brand-warning',
      danger: 'border-brand-danger-border bg-brand-danger-soft text-brand-danger',
      outline: 'border-brand-border-strong bg-transparent text-brand-ink-secondary',
    },
  },
  defaultVariants: { variant: 'primary' },
});

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };

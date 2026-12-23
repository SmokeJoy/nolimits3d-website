import { cva, type VariantProps } from 'class-variance-authority';
import clsx, { type ClassValue } from 'clsx';
import type { ComponentPropsWithoutRef } from 'react';

/* clsx only: tailwind-merge's class-group heuristics misclassify custom token
   utilities (e.g. color `text-button-text-primary` vs size `text-body`) and
   silently drop valid classes. Distinct CSS properties never truly conflict. */
function cn(...inputs: ClassValue[]): string {
  return clsx(inputs);
}

const textareaVariants = cva(
  [
    /* min-h-11 (44px) satisfies the mobile touch target; text-body is 1rem
       (16px), which keeps iOS Safari from force-zooming on focus. */
    'flex min-h-11 w-full rounded-md border bg-bg-surface px-3 py-2 text-body text-text-primary',
    'placeholder:text-text-secondary',
    'transition-colors duration-(--duration-fast) ease-standard motion-reduce:transition-none',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
    'disabled:pointer-events-none disabled:opacity-50',
  ],
  {
    variants: {
      error: {
        true: 'border-status-error focus-visible:outline-status-error',
        false: 'border-border-default hover:border-border-hover',
      },
    },
    defaultVariants: {
      error: false,
    },
  },
);

export interface TextareaProps
  extends ComponentPropsWithoutRef<'textarea'>, VariantProps<typeof textareaVariants> {}

/**
 * Multi-line text-entry primitive built on the native `<textarea>`.
 *
 * Mirrors `Input` semantics: `error` drives both the visual error border and
 * `aria-invalid`, the focus ring uses the `focus-ring` token only, the
 * transition is disabled under reduced motion, and the control works as a
 * `FormField` child (id/description/error wiring included).
 */
export function Textarea({ className, error, disabled, rows = 4, ...props }: TextareaProps) {
  return (
    <textarea
      rows={rows}
      className={cn(textareaVariants({ error }), className)}
      disabled={disabled}
      aria-invalid={error ? true : undefined}
      {...props}
    />
  );
}

'use client';

import { forwardRef } from 'react';
import { motion, HTMLMotionProps } from 'framer-motion';
import { cn } from '@/components/shared/lib/utils';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'glass';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'size'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  glow?: boolean;
  loading?: boolean;
  children: React.ReactNode;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary: `
    bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--btn-primary-border)]
    hover:bg-[var(--btn-primary-hover-bg)] hover:border-[var(--btn-primary-hover-border)]
    active:bg-[var(--btn-primary-active-bg)]
  `,
  secondary: `
    bg-[var(--btn-secondary-bg)] text-[var(--btn-secondary-text)] border-[var(--btn-secondary-border)]
    hover:bg-[var(--btn-secondary-hover-bg)] hover:border-[var(--btn-secondary-hover-border)]
    active:bg-[var(--btn-secondary-active-bg)]
  `,
  ghost: `
    bg-[var(--btn-ghost-bg)] text-[var(--btn-ghost-text)] border-[var(--btn-ghost-border)]
    hover:bg-[var(--btn-ghost-hover-bg)] hover:text-[var(--btn-ghost-hover-text)] hover:border-[var(--btn-ghost-hover-border)]
    active:bg-[var(--btn-ghost-active-bg)]
  `,
  danger: `
    bg-[var(--btn-danger-bg)] text-[var(--btn-danger-text)] border-[var(--btn-danger-border)]
    hover:bg-[var(--btn-danger-hover-bg)] hover:border-[var(--btn-danger-hover-border)]
    active:bg-[var(--btn-danger-active-bg)]
  `,
  glass: `
    bg-[var(--panel-bg-glass)] text-white border border-white/10 backdrop-blur-md
    hover:bg-white/10 hover:border-white/30
    active:bg-white/20
  `,
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs gap-1.5',
  md: 'px-4 py-2 text-sm gap-2',
  lg: 'px-6 py-3 text-base gap-2.5',
};

const glowStyles: Record<ButtonVariant, string> = {
  primary: '[box-shadow:var(--glow-primary)] hover:[box-shadow:var(--glow-primary-lg)]',
  secondary: '[box-shadow:var(--glow-secondary)] hover:[box-shadow:var(--glow-secondary-lg)]',
  ghost: 'hover:[box-shadow:var(--glow-white-sm)]',
  danger: '[box-shadow:var(--glow-danger)] hover:[box-shadow:var(--glow-danger)]',
  glass: 'hover:[box-shadow:var(--glow-white-sm)]',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({
    variant = 'primary',
    size = 'md',
    glow = false,
    loading = false,
    className,
    children,
    disabled,
    ...props
  }, ref) => {
    return (
      <motion.button
        ref={ref}
        whileHover={{ scale: disabled ? 1 : 1.02 }}
        whileTap={{ scale: disabled ? 1 : 0.98 }}
        transition={{ duration: 0.15 }}
        disabled={disabled || loading}
        className={cn(
          // Base styles
          'relative inline-flex items-center justify-center font-display font-medium',
          'border rounded uppercase tracking-wider',
          'transition-all duration-[var(--duration-default)] ease-[var(--ease-default)]',
          'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none',
          // Variant & size
          variantStyles[variant],
          sizeStyles[size],
          // Glow effect
          glow && glowStyles[variant],
          className
        )}
        {...props}
      >
        {loading && (
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
          </span>
        )}
        <span className={cn('flex items-center gap-inherit', loading && 'invisible')}>
          {children}
        </span>
      </motion.button>
    );
  }
);

Button.displayName = 'Button';

export default Button;

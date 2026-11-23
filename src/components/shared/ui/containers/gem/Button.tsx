'use client';

import { forwardRef } from 'react';
import { motion, HTMLMotionProps } from 'framer-motion';
import { cn } from '@/components/shared/lib/utils';
import { DUR } from '@/components/shared/lib/motion';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'glass';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'size'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  glow?: boolean;
  loading?: boolean;
  children: React.ReactNode;
}

// Interim, on the tokens (Controls in step 2 finishes it: action / quiet, ticks, press burst).
// action = outlined gold; quiet = signal line. primary → action; secondary, ghost, glass, danger → quiet.
const ACTION = 'bg-gold/10 border-gold text-gold hover:bg-gold/16 active:bg-gold/22 [--glow-color:var(--color-gold)]';
const QUIET = 'border-signal/40 text-text-muted hover:border-signal/80 hover:text-text active:bg-signal/14 [--glow-color:var(--color-signal)]';

const variantStyles: Record<ButtonVariant, string> = {
  primary: ACTION,
  secondary: QUIET,
  ghost: QUIET,
  danger: QUIET,
  glass: QUIET,
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'px-3 py-2 text-small gap-2',
  md: 'px-4 py-2 text-body gap-2',
  lg: 'px-6 py-3 text-lead gap-3',
};

// Glow means alive: hover/active glow in the variant's color; the launch (primary + glow) glows at rest
const glowStyles: Record<ButtonVariant, string> = {
  primary: 'shadow-glow-active',
  secondary: '',
  ghost: '',
  danger: '',
  glass: '',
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
        transition={{ duration: DUR.fast }}
        disabled={disabled || loading}
        className={cn(
          // Base styles
          'relative inline-flex items-center justify-center font-display font-medium',
          'border uppercase tracking-wide',
          'transition-[color,background-color,border-color,box-shadow] duration-(--duration-base) ease-(--ease-standard)',
          'hover:shadow-glow-hover active:shadow-glow-active',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal',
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

'use client';

import { forwardRef, HTMLAttributes } from 'react';
import { cn } from '@/components/shared/lib/utils';

// Heading component
type HeadingLevel = 'h1' | 'h2' | 'h3' | 'h4';

interface HeadingProps extends HTMLAttributes<HTMLHeadingElement> {
  level?: HeadingLevel;
  glow?: boolean;
  children: React.ReactNode;
}

const headingStyles: Record<HeadingLevel, string> = {
  h1: 'text-3xl md:text-4xl',
  h2: 'text-2xl md:text-3xl',
  h3: 'text-xl md:text-2xl',
  h4: 'text-lg md:text-xl',
};

export const Heading = forwardRef<HTMLHeadingElement, HeadingProps>(
  ({ level = 'h2', glow = false, className, children, ...props }, ref) => {
    const Component = level;

    return (
      <Component
        ref={ref}
        className={cn(
          'font-display font-bold uppercase tracking-wider text-[var(--color-primary)]',
          headingStyles[level],
          glow && 'text-glow-primary',
          className
        )}
        {...props}
      >
        {children}
      </Component>
    );
  }
);

Heading.displayName = 'Heading';

// Label component
interface LabelProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'muted' | 'accent';
  size?: 'sm' | 'md' | 'lg';
  mono?: boolean;
  children: React.ReactNode;
}

const labelVariantStyles = {
  default: 'text-[var(--foreground-secondary)]',
  muted: 'text-[var(--foreground-muted)]',
  accent: 'text-[var(--color-primary)]',
};

const labelSizeStyles = {
  sm: 'text-xs',
  md: 'text-sm',
  lg: 'text-base',
};

export const Label = forwardRef<HTMLSpanElement, LabelProps>(
  ({ variant = 'default', size = 'md', mono = false, className, children, ...props }, ref) => {
    return (
      <span
        ref={ref}
        className={cn(
          'font-display uppercase tracking-wider',
          labelVariantStyles[variant],
          labelSizeStyles[size],
          mono && 'font-mono tabular-nums',
          className
        )}
        {...props}
      >
        {children}
      </span>
    );
  }
);

Label.displayName = 'Label';

// Paragraph component
interface ParagraphProps extends HTMLAttributes<HTMLParagraphElement> {
  variant?: 'default' | 'muted' | 'small';
  children: React.ReactNode;
}

const paragraphVariantStyles = {
  default: 'text-[var(--foreground-secondary)] text-sm leading-relaxed',
  muted: 'text-[var(--foreground-muted)] text-sm leading-relaxed',
  small: 'text-[var(--color-neutral-400)] text-xs leading-relaxed',
};

export const Paragraph = forwardRef<HTMLParagraphElement, ParagraphProps>(
  ({ variant = 'default', className, children, ...props }, ref) => {
    return (
      <p
        ref={ref}
        className={cn(paragraphVariantStyles[variant], className)}
        {...props}
      >
        {children}
      </p>
    );
  }
);

Paragraph.displayName = 'Paragraph';

// Code/Mono text component
interface CodeProps extends HTMLAttributes<HTMLElement> {
  inline?: boolean;
  children: React.ReactNode;
}

export const Code = forwardRef<HTMLElement, CodeProps>(
  ({ inline = true, className, children, ...props }, ref) => {
    if (inline) {
      return (
        <code
          ref={ref}
          className={cn(
            'px-1.5 py-0.5 rounded bg-[var(--panel-bg)] border border-[var(--panel-border-light)]',
            'font-mono text-sm text-[var(--color-primary-300)]',
            className
          )}
          {...props}
        >
          {children}
        </code>
      );
    }

    return (
      <pre
        ref={ref as React.Ref<HTMLPreElement>}
        className={cn(
          'p-4 rounded-lg bg-[var(--modal-bg)]/80 border border-[var(--panel-border-light)]',
          'font-mono text-sm text-[var(--foreground-secondary)] overflow-x-auto',
          className
        )}
        {...props}
      >
        <code>{children}</code>
      </pre>
    );
  }
);

Code.displayName = 'Code';

// DataValue component for displaying labeled data
interface DataValueProps extends HTMLAttributes<HTMLDivElement> {
  label: string;
  value: React.ReactNode;
  direction?: 'horizontal' | 'vertical';
}

export const DataValue = forwardRef<HTMLDivElement, DataValueProps>(
  ({ label, value, direction = 'vertical', className, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          'flex',
          direction === 'vertical' ? 'flex-col gap-1' : 'flex-row items-center gap-3',
          className
        )}
        {...props}
      >
        <span className="font-display text-xs uppercase tracking-wider text-[var(--foreground-muted)]">
          {label}
        </span>
        <span className="text-sm text-[var(--color-neutral-200)] tabular-nums">
          {value}
        </span>
      </div>
    );
  }
);

DataValue.displayName = 'DataValue';

export default Heading;

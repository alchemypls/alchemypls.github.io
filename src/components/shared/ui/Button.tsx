"use client";

import { forwardRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/components/shared/lib/utils";
import { Projection } from "@/components/shared/ui/effects/Projection";
import { Ticks } from "@/components/shared/ui/Ticks";
import { PressBurst } from "@/components/shared/ui/effects/PressBurst";

/**
 * The one Button (Controls). Two variants:
 * - action: outlined gold with corner ticks — "the action" (LAUNCH SHIP).
 * - quiet: a signal line, muted text — everything else.
 * Rest has no glow; hover glows, press glows harder and fires the press burst;
 * focus is a 2px signal ring; disabled is a faint line, no ticks, no glow.
 * Pass `href` to render a link (external links open in a new tab with ↗).
 */
type Variant = "action" | "quiet";
type Size = "sm" | "md" | "lg";

interface Common {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  children: ReactNode;
  className?: string;
}
type AsButton = Common & ButtonHTMLAttributes<HTMLButtonElement> & { href?: undefined };
type AsLink = Common & AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; disabled?: boolean };
export type ButtonProps = AsButton | AsLink;

const VARIANT: Record<Variant, string> = {
  action:
    "bg-gold/10 border-gold/89 text-gold hover:bg-gold/16 active:bg-gold/22 [--glow-color:var(--color-gold)]",
  quiet:
    "border-signal/40 text-text-muted hover:border-signal/80 hover:text-text active:bg-signal/14 [--glow-color:var(--color-signal)]",
};

const SIZE: Record<Size, string> = {
  sm: "h-6 px-2 font-mono text-micro tracking-wide",
  md: "h-8 px-4 font-display font-semibold text-small tracking-spaced",
  lg: "h-10 px-6 font-display font-bold text-lead tracking-spaced",
};

// 44px hit area on coarse pointers (touch) for the short sizes
const HIT_PAD = "pointer-coarse:before:absolute pointer-coarse:before:-inset-x-1 pointer-coarse:before:-inset-y-[10px] pointer-coarse:before:content-['']";

// The action's burst alternates gold and flame (Effects)
const ACTION_BURST = ["#ffd03b", "#f88f05"];

const DISABLED = "border-text-faint/35 text-text-faint bg-transparent shadow-none cursor-not-allowed hover:bg-transparent hover:border-text-faint/35 hover:text-text-faint hover:shadow-none active:bg-transparent active:shadow-none";

export const Button = forwardRef<HTMLButtonElement | HTMLAnchorElement, ButtonProps>(function Button(props, ref) {
  const { variant = "quiet", size = "md", loading = false, className, children, ...rest } = props;
  const disabled = !!rest.disabled || loading;
  const classes = cn(
    "projected relative isolate inline-flex items-center justify-center gap-2 whitespace-nowrap uppercase border leading-none select-none",
    "transition-[color,background-color,border-color,box-shadow] duration-(--duration-fast) ease-(--ease-standard)",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal",
    "hover:shadow-glow-hover active:shadow-glow-active",
    VARIANT[variant],
    SIZE[size],
    size !== "lg" && HIT_PAD,
    disabled && DISABLED,
    className,
  );
  const inner = (
    <>
      <Ticks
        size={size === "sm" ? "button-sm" : "button"}
        className="border-gold/89"
        hidden={variant !== "action" || disabled}
      />
      <Projection dropouts={!disabled} />
      {!disabled && <PressBurst colors={variant === "action" ? ACTION_BURST : undefined} />}
      {loading && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px overflow-hidden"
        >
          <span className="block h-px w-1/3 bg-signal motion-safe:animate-[loading-scan_500ms_linear_infinite]" />
        </span>
      )}
      <span className="relative flex items-center gap-2">{children}</span>
    </>
  );

  if (rest.href !== undefined) {
    const { href, disabled: _d, target, rel, ...a } = rest as AsLink;
    void _d;
    const external = /^https?:\/\//.test(href);
    return (
      <a
        ref={ref as React.Ref<HTMLAnchorElement>}
        href={disabled ? undefined : href}
        aria-disabled={disabled || undefined}
        aria-busy={loading || undefined}
        target={target ?? (external ? "_blank" : undefined)}
        rel={rel ?? (external ? "noopener noreferrer" : undefined)}
        className={classes}
        {...a}
      >
        {inner}
      </a>
    );
  }
  const { type, ...b } = rest as AsButton;
  return (
    <button
      ref={ref as React.Ref<HTMLButtonElement>}
      type={type ?? "button"}
      aria-busy={loading || undefined}
      className={classes}
      {...b}
      disabled={disabled}
    >
      {inner}
    </button>
  );
});

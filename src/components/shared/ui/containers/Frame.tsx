import { forwardRef, type CSSProperties, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "@/components/shared/lib/utils";
import { Ticks } from "@/components/shared/ui/Ticks";

/**
 * Frame: the AR overlay's surface (Containers). See-through void with a faint
 * signal wash, 4px frost, a 1px signal line, square, corner ticks; shown at
 * 90% like every projected component.
 *
 * - variant "reading" (Readout, Menu list, Detail, Cori's Plate): void/60 so
 *   body and meta stay ≥ 4.5:1 over the brightest nebula. Default: void/35.
 * - alive: the line brightens and glows (its --glow-color, signal by default).
 * - interactive: hover / focus glow.
 * - eyebrow + title: the optional header.
 */
export interface FrameProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  variant?: "default" | "reading";
  alive?: boolean;
  interactive?: boolean;
  eyebrow?: ReactNode;
  title?: ReactNode;
  /** The header title's element (h1 for a section's own frame). */
  titleAs?: "h1" | "h2" | "h3";
  as?: "div" | "section" | "aside" | "article";
  /** Padding: "frame" p-4 / tablet p-6 · "plate" px-3 py-2 · "none". */
  pad?: "frame" | "plate" | "none";
  children?: ReactNode;
  style?: CSSProperties;
}

export const Frame = forwardRef<HTMLElement, FrameProps>(function Frame(
  {
    variant = "default",
    alive = false,
    interactive = false,
    eyebrow,
    title,
    titleAs: TitleTag = "h2",
    as: Tag = "div",
    pad = "frame",
    className,
    children,
    ...rest
  },
  ref,
) {
  const plate = pad === "plate";
  return (
    <Tag
      ref={ref as never}
      className={cn(
        "projected relative isolate border backdrop-blur-xs",
        variant === "reading" ? "bg-void/60" : "bg-void/35",
        alive ? "border-signal/80 shadow-glow-active" : "border-signal/35",
        interactive && !alive && "hover:shadow-glow-hover focus-within:shadow-glow-hover",
        "transition-[border-color,box-shadow] duration-(--duration-base) ease-(--ease-enter)",
        pad === "frame" && "p-4 tablet:p-6",
        plate && "px-3 py-2",
        className,
      )}
      {...rest}
    >
      {/* the signal wash */}
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-signal/6" />
      <Ticks size={plate ? "plate" : "frame"} />
      {(eyebrow || title) && (
        <header className="mb-3 flex flex-col gap-1">
          {eyebrow && (
            <span className="font-mono text-micro uppercase tracking-spaced text-signal">{eyebrow}</span>
          )}
          {title && (
            <TitleTag className="font-display text-title font-bold uppercase tracking-wide leading-tight text-text">
              {title}
            </TitleTag>
          )}
        </header>
      )}
      {children}
    </Tag>
  );
});

/** Plate: a small Frame (8px ticks, px-3 py-2, no header) for HUD readouts and Cori. */
export const Plate = forwardRef<HTMLElement, Omit<FrameProps, "pad" | "eyebrow" | "title">>(function Plate(props, ref) {
  return <Frame ref={ref} pad="plate" {...props} />;
});

import { forwardRef, useEffect, useId, useRef, useState, type CSSProperties, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "@/components/shared/lib/utils";
import { Ticks } from "@/components/shared/ui/Ticks";
import { Projection } from "@/components/shared/ui/effects/Projection";

/**
 * Frame: the AR overlay's surface (Containers). See-through void with a faint
 * signal wash, 4px frost, a 1px signal line, square, corner ticks; shown at
 * 90% like every projected component.
 *
 * - variant "reading" (Readout, Menu list, Detail, C.O.R's Plate): void/60 so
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
  /**
   * Scroll the body inside the frame (Layouts: content scrolls inside its
   * Frame, never the page): classes for the scroll box, e.g. its max-height.
   * The header and the ticks stay put.
   */
  scrollClassName?: string;
  children?: ReactNode;
  style?: CSSProperties;
}

/**
 * The scroll box: when its content overflows it joins the tab order (so the
 * keyboard can scroll it) as a region named by the frame's title.
 */
function ScrollBox({ className, labelledBy, children }: { className?: string; labelledBy?: string; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setOverflows(el.scrollHeight > el.clientHeight + 1);
    const ro = new ResizeObserver(check);
    ro.observe(el);
    for (const c of el.children) ro.observe(c);
    check();
    return () => ro.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      data-scroll=""
      {...(overflows ? { tabIndex: 0, role: "region", "aria-labelledby": labelledBy } : {})}
      className={cn(
        "min-h-0 overflow-y-auto overscroll-contain",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal",
        className,
      )}
    >
      {children}
    </div>
  );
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
    scrollClassName,
    className,
    children,
    ...rest
  },
  ref,
) {
  const plate = pad === "plate";
  const titleId = useId();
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
        // a scrolling body shrinks to the frame's max-height; the header stays
        scrollClassName !== undefined && "flex min-h-0 flex-col",
        className,
      )}
      {...rest}
    >
      {/* the signal wash */}
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-signal/6" />
      <Ticks size={plate ? "plate" : "frame"} />
      <Projection />
      {(eyebrow || title) && (
        <header className="mb-3 flex shrink-0 flex-col gap-1">
          {eyebrow && (
            <span className="font-mono text-micro uppercase tracking-spaced text-signal">{eyebrow}</span>
          )}
          {title && (
            <TitleTag id={titleId} className="font-display text-title font-bold uppercase tracking-wide leading-tight text-text">
              {title}
            </TitleTag>
          )}
        </header>
      )}
      {scrollClassName !== undefined ? (
        <ScrollBox className={scrollClassName} labelledBy={title ? titleId : undefined}>
          {children}
        </ScrollBox>
      ) : (
        children
      )}
    </Tag>
  );
});

/** Plate: a small Frame (8px ticks, px-3 py-2, no header) for HUD readouts and C.O.R. */
export const Plate = forwardRef<HTMLElement, Omit<FrameProps, "pad" | "eyebrow" | "title">>(function Plate(props, ref) {
  return <Frame ref={ref} pad="plate" {...props} />;
});

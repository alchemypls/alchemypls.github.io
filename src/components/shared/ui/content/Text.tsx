import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/components/shared/lib/utils";

/**
 * The five text parts (Content Blocks). Everything is left-aligned on the
 * frame's padding line. Gaps between them: eyebrow→title 4, title→meta 4,
 * meta→body 12, body→tags 16, tags→links 16.
 */

type P = HTMLAttributes<HTMLElement> & { children?: ReactNode };

/** Mono micro, signal, spaced caps. */
export function Eyebrow({ className, ...p }: P) {
  return <span className={cn("block font-mono text-micro uppercase tracking-spaced text-signal", className)} {...p} />;
}

/** Rajdhani 700 title; `row` is the smaller size used in a Menu list row. */
export function EntryTitle({ className, row = false, as: Tag = "h2", ...p }: P & { row?: boolean; as?: "h1" | "h2" | "h3" | "span" }) {
  return (
    <Tag
      className={cn("block font-display font-bold leading-tight text-text", row ? "text-lead" : "text-title", className)}
      {...p}
    />
  );
}

/** Mono micro, faint, caps: dates, periods, impact. */
export function Meta({ className, ...p }: P) {
  return <span className={cn("block font-mono text-micro uppercase tracking-wide text-text-faint", className)} {...p} />;
}

/** Inter 14, muted, relaxed, ≤ 65ch. */
export function Body({ className, ...p }: P) {
  return <div className={cn("max-w-[65ch] text-body leading-relaxed text-text-muted [&>p+p]:mt-3", className)} {...p} />;
}

/** Mono micro caps on plum, 2px. */
export function Chip({ className, ...p }: P) {
  return (
    <span
      className={cn("inline-block rounded-sm bg-plum px-2 py-0.5 font-mono text-micro uppercase text-text-muted", className)}
      {...p}
    />
  );
}

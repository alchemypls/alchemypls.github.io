import { cn } from "@/components/shared/lib/utils";

/**
 * Corner ticks: four 2px L-shapes on a frame's corners, the mark of the AR
 * overlay (Shape & Depth). Place inside a `relative` element; they sit over
 * its 1px border. Colors run at 89% so they read ≈ 80% under a 90% root.
 *
 * size: "frame" = 12px (8 on phones) · "plate" = 8 · "button" = 8 · "button-sm" = 6.
 */
export type TickSize = "frame" | "plate" | "button" | "button-sm";

const SIZE: Record<TickSize, string> = {
  frame: "size-2 tablet:size-3",
  plate: "size-2",
  button: "size-2",
  "button-sm": "size-1.5",
};

const CORNERS = [
  "-top-px -left-px border-t-2 border-l-2",
  "-top-px -right-px border-t-2 border-r-2",
  "-bottom-px -left-px border-b-2 border-l-2",
  "-bottom-px -right-px border-b-2 border-r-2",
];

export function Ticks({
  size = "frame",
  className = "border-signal/89",
  hidden = false,
}: {
  size?: TickSize;
  /** Border color class for the ticks (default signal at 89%). */
  className?: string;
  hidden?: boolean;
}) {
  if (hidden) return null;
  return (
    <>
      {CORNERS.map((c) => (
        <span
          key={c}
          aria-hidden="true"
          data-tick=""
          className={cn("pointer-events-none absolute z-10", SIZE[size], c, className)}
        />
      ))}
    </>
  );
}

/**
 * Floated spacer elements that make text flow around corner filigree.
 *
 * Uses CSS `shape-outside` with triangular polygons so inline content
 * (text, badges, etc.) wraps around the diagonal corner area rather
 * than hiding behind the filigree ornament.
 *
 * Render <TopCornerSpacers /> as the first children of the content
 * wrapper and <BottomCornerSpacers /> as the last children.
 */

interface CornerSpacerProps {
  /** Matches CornerFiligree size tokens */
  size?: "sm" | "md";
}

const SPACER_SIZES = {
  sm: "w-8 h-8 md:w-10 md:h-10",
  md: "w-10 h-10 md:w-12 md:h-12",
} as const;

export function TopCornerSpacers({ size = "md" }: CornerSpacerProps) {
  return (
    <>
      <div
        className={`float-left ${SPACER_SIZES[size]}`}
        style={{ shapeOutside: "polygon(0 0, 100% 0, 0 100%)" }}
        aria-hidden
      />
      <div
        className={`float-right ${SPACER_SIZES[size]}`}
        style={{ shapeOutside: "polygon(0 0, 100% 0, 100% 100%)" }}
        aria-hidden
      />
    </>
  );
}

export function BottomCornerSpacers({ size = "md" }: CornerSpacerProps) {
  return (
    <>
      <div
        className={`float-left ${SPACER_SIZES[size]}`}
        style={{ shapeOutside: "polygon(0 0, 0 100%, 100% 100%)" }}
        aria-hidden
      />
      <div
        className={`float-right ${SPACER_SIZES[size]}`}
        style={{ shapeOutside: "polygon(100% 0, 0 100%, 100% 100%)" }}
        aria-hidden
      />
    </>
  );
}

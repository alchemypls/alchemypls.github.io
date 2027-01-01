"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Entry } from "@/components/home/pages/types";
import { cn } from "@/components/shared/lib/utils";
import { useMedia } from "@/components/shared/lib/useMedia";
import { Button } from "@/components/shared/ui/Button";

/**
 * A project's three tiles: About and PDF side by side, the Clip under them.
 * Tapping a tile opens it; the other two shrink to labelled strips (tap one
 * to switch, tap the open tile's bar to go back to three even tiles).
 * The grid's track sizes change, and the browser animates them (minmax with
 * fr on both sides, so the tracks interpolate rather than jump).
 *
 * PDF: from 1280 wide the open tile shows the browser's PDF viewer; below,
 * phones can't show a PDF in a page, so it shows the screenshot and a link.
 * Clip: a muted looping video (5–8 s), playing only while it can be seen.
 * A file not there yet shows a placeholder.
 */

type Tile = "about" | "pdf" | "clip";

const STRIP = "1.5rem";
const OPEN = (fr: number) => `minmax(${STRIP}, ${fr}fr)`;
const EVEN = `${OPEN(1)} ${OPEN(1)}`;

/** Grid columns and rows for each state: null = three even tiles. */
function tracks(open: Tile | null): { cols: string; rows: string } {
  switch (open) {
    case "about":
      return { cols: `${OPEN(1)} ${OPEN(0)}`, rows: `${OPEN(1)} ${OPEN(0)}` };
    case "pdf":
      return { cols: `${OPEN(0)} ${OPEN(1)}`, rows: `${OPEN(1)} ${OPEN(0)}` };
    case "clip":
      return { cols: EVEN, rows: `${OPEN(0)} ${OPEN(1)}` };
    default:
      return { cols: EVEN, rows: EVEN };
  }
}

const LABEL: Record<Tile, string> = { about: "About", pdf: "PDF", clip: "Clip" };

export function ProjectTiles({ entry, about }: { entry: Entry; about: ReactNode }) {
  const files = entry.tiles ?? {};
  const wide = useMedia("(min-width: 1280px)");
  const [open, setOpen] = useState<Tile | null>(null);

  // Another project selected: start from three even tiles
  const [shownFor, setShownFor] = useState(entry.title);
  if (shownFor !== entry.title) {
    setShownFor(entry.title);
    setOpen(null);
  }

  const { cols, rows } = tracks(open);
  const [fitRef, fitMax] = useFitHeight();
  const toggle = (t: Tile) => setOpen((o) => (o === t ? null : t));

  // A strip: the tile is shut while another is open
  const strip = (t: Tile) => open !== null && open !== t;
  // The About and PDF strips stand upright when their column is the thin one
  const upright = (t: Tile) => t !== "clip" && strip(t) && (open === "about" || open === "pdf");

  return (
    <div
      ref={fitRef}
      className={cn(
        // tiles share 1px lines: the grid's own colour shows through a 1px gap
        "grid w-full gap-px border border-signal/35 bg-signal/35",
        // its shape, then no taller than the room it has (useFitHeight)
        wide ? "aspect-[16/9]" : "aspect-[3/4]",
        "transition-[grid-template-columns,grid-template-rows] duration-(--duration-enter) ease-(--ease-standard) motion-reduce:transition-none",
      )}
      style={{ gridTemplateColumns: cols, gridTemplateRows: rows, maxHeight: fitMax }}
    >
      {(["about", "pdf", "clip"] as const).map((t) => (
        <TileBox
          key={t}
          tile={t}
          open={open === t}
          strip={strip(t)}
          upright={upright(t)}
          onToggle={() => toggle(t)}
          title={entry.title}
          noPdf={!files.pdf && !!files.shot}
        >
          {/* Shut, the text is cut off (a tap opens the tile); open, it scrolls only if it must */}
          {t === "about" && (
            <div data-scroll="" className={cn("h-full overscroll-contain pr-1", open === "about" ? "overflow-y-auto" : "overflow-hidden")}>
              {about}
            </div>
          )}
          {t === "pdf" && <PdfTile pdf={files.pdf} shot={files.shot} title={entry.title} live={wide && open === "pdf"} />}
          {t === "clip" && <ClipTile clip={files.clip} poster={files.poster} />}
        </TileBox>
      ))}
    </div>
  );
}

/**
 * The most the tiles can be tall and still show whole, with what sits above
 * them in view too. Below 1280: the list's scroll box less the project's row
 * (the row scrolls to the top when it opens). From 1280: the Detail's window
 * less the Detail's header and padding. Kept up as they resize.
 */
function useFitHeight() {
  const ref = useRef<HTMLDivElement>(null);
  const [max, setMax] = useState<number | undefined>(undefined);
  useEffect(() => {
    const grid = ref.current;
    const box = grid?.closest<HTMLElement>("[data-scroll]");
    if (!grid || !box) return;
    // From 1280 the Detail grows with its content, so its box can't say how
    // much room there is: the window it sits in (Layout's data-fit) does
    const win = grid.closest<HTMLElement>("[data-fit]");
    const measure = () => {
      // Below 1280: the accordion region under the project's row (not any
      // role=region: the Detail's scroll box takes that role when it overflows)
      const row = grid.closest("[data-row-detail]")?.previousElementSibling;
      const g = grid.getBoundingClientRect().top;
      let room: number;
      if (row) room = box.clientHeight - (g - row.getBoundingClientRect().top);
      else {
        const frame = box.parentElement ?? box;
        const f = getComputedStyle(frame);
        const below = parseFloat(f.paddingBottom) + parseFloat(f.borderBottomWidth);
        room = (win?.clientHeight ?? box.clientHeight) - (g - frame.getBoundingClientRect().top) - below;
      }
      setMax(Math.max(160, Math.floor(room)));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    if (win) ro.observe(win);
    measure();
    return () => ro.disconnect();
  }, []);
  return [ref, max] as const;
}

function TileBox({
  tile,
  open,
  strip,
  upright,
  onToggle,
  title,
  noPdf = false,
  children,
}: {
  tile: Tile;
  open: boolean;
  strip: boolean;
  upright: boolean;
  onToggle: () => void;
  title: string;
  /** The PDF tile holds only a picture: it's labelled Image */
  noPdf?: boolean;
  children: ReactNode;
}) {
  const label = LABEL[tile] === "PDF" && noPdf ? "Image" : LABEL[tile];
  return (
    <section
      aria-label={`${title}: ${label}`}
      className={cn(
        "relative flex min-h-0 min-w-0 flex-col overflow-hidden bg-void",
        tile === "clip" && "col-span-2",
        open && "ring-1 ring-inset ring-signal/80",
      )}
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          e.stopPropagation();
          onToggle();
        }
      }}
    >
      {/* The tile's bar: its label, and the button that opens or shuts it */}
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className={cn(
          "flex shrink-0 items-center gap-2 font-mono text-micro uppercase tracking-spaced text-signal",
          "hover:bg-signal/8 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-signal",
          strip ? "h-full w-full justify-center" : "h-5 justify-between px-2",
          upright && "[writing-mode:vertical-rl]",
        )}
      >
        <span>{label}</span>
        {!strip && (
          <span aria-hidden="true" className="text-text-faint">
            {open ? "×" : "+"}
          </span>
        )}
        <span className="sr-only">{open ? " (shut)" : " (open)"}</span>
      </button>
      {/* Its content: hidden in a strip; a shut even tile opens on a tap anywhere */}
      {!strip && (
        <div className={cn("relative min-h-0 flex-1", tile === "about" && "px-2 pb-2")}>
          {children}
          {!open && (
            <button
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              onClick={onToggle}
              className="absolute inset-0 cursor-pointer bg-gradient-to-t from-void/50 to-transparent"
            />
          )}
        </div>
      )}
    </section>
  );
}

function Placeholder({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full items-center justify-center font-mono text-micro uppercase tracking-wide text-text-faint">
      {children}
    </div>
  );
}

function PdfTile({ pdf, shot, title, live }: { pdf?: string; shot?: string; title: string; live: boolean }) {
  if (live && pdf) {
    return <iframe src={`${pdf}#view=FitH`} title={`${title}: PDF`} className="h-full w-full bg-white" />;
  }
  return (
    <div className="relative h-full">
      <div className="h-full">
        {shot ? (
          // eslint-disable-next-line @next/next/no-img-element -- static export: no image optimiser
          <img src={shot} alt={pdf ? `${title}: the PDF's first page` : `${title}: an image`} className="h-full w-full object-cover object-top" loading="lazy" />
        ) : (
          <Placeholder>Screenshot coming</Placeholder>
        )}
      </div>
      {pdf && (
        <Button href={pdf} size="sm" variant="quiet" className="absolute bottom-1 left-1 z-10 bg-void/80" aria-label="Open the PDF (opens in a new tab)">
          Open PDF <span aria-hidden="true">↗</span>
        </Button>
      )}
    </div>
  );
}

/** Muted and looping; plays only while on screen, and not at all under reduced motion until opened. */
function ClipTile({ clip, poster }: { clip?: string; poster?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const calm = useMedia("(prefers-reduced-motion: reduce)");
  useEffect(() => {
    const v = ref.current;
    if (!v || calm) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) v.play().catch(() => {});
      else v.pause();
    });
    io.observe(v);
    return () => io.disconnect();
  }, [calm, clip]);
  if (!clip) return <Placeholder>Clip coming</Placeholder>;
  return (
    <video
      ref={ref}
      src={clip}
      poster={poster}
      muted
      loop
      playsInline
      preload="metadata"
      controls={calm}
      className="h-full w-full bg-void object-cover"
    />
  );
}

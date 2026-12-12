"use client";

import { useEffect, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/components/shared/lib/utils";
import { DUR, EASE } from "@/components/shared/lib/motion";
import { useCorMenu, type CorMenuItem } from "@/components/shared/lib/corMenu";
import { useSurveyStore } from "@/store/surveyStore";
import { useCorSite } from "@/components/home/cor/corSite";
import { pressOrb } from "@/components/game/play/orbInput";
import { playCue, useSound } from "@/components/shared/lib/sound";

/**
 * The layout (owner, 2026-12-06: "under and wide"): rows of plates running
 * left from the ? button (44 px), the first row level with it, the next ones
 * below, the first item nearest the ?. Nothing covers C.O.R's arc above. Rows
 * wrap at the width given (at most MAX_W, less where the screen runs out).
 * (Before: a column rising from the ?, over the arc.)
 */
const HALF = 22, GAP = 8, ROW = 28;
/** The rows' widest (px): about four plates. */
export const MAX_W = 290;

/** The menu's items, by where you are. Nearby and the Index are game only. */
export function corMenuItems(playing: boolean, hushed: boolean, muted: boolean, finaleReady = false, touring = false): CorMenuItem[] {
  // Hush and Mute in one (owner, 2026-12-09): quiet is both, and a pick sets both
  // the same way (from either half on, its first pick goes fully quiet)
  const quiet = hushed && muted;
  const hush: CorMenuItem = {
    id: "hush",
    label: quiet ? "Sound" : "Mute",
    hint: quiet ? "Sounds and chat back on" : "No sounds; she talks only when asked",
    run: () => {
      const want = !quiet;
      if (useCorMenu.getState().hushed !== want) useCorMenu.getState().toggleHush();
      if (useSound.getState().muted !== want) useSound.getState().toggleMute();
    },
  };
  if (playing)
    return [
      // Her reward once the Index is complete (label and hint wait on the owner's copy: sheet, C.O.R · Game)
      ...(finaleReady
        ? [{ id: "finale", label: "A Waltz back", hint: "The whole song", run: () => useCorMenu.getState().askFinale() }]
        : []),
      // The first-flight tour, while it runs
      ...(touring ? [{ id: "skip", label: "Skip lesson", hint: "Fly on your own", run: () => useCorMenu.getState().skipTour() }] : []),
      // (No Recall: a click of her button already brings the silk back, owner 2026-12-09)
      // Hint and Nearby in one (owner, 2026-12-09): she says where to next and rings what's around
      {
        id: "hint", label: "Hint", hint: "Where to next, and ring what's around",
        run: () => { pressOrb("ask"); useCorMenu.getState().showNearby(); },
      },
      { id: "index", label: "Index", hint: "What we've learned", run: () => useCorMenu.getState().setIndexOpen(true) },
      hush,
    ];
  // The site: only the tour (owner, 2026-12-04); a tap of ? is how you move down a section
  return [{ id: "tour", label: "Replay tour", hint: "From the welcome", run: () => useCorSite.getState().start() }];
}


/** The enabled item under the pointer at (x, y) (viewport px), or null: the plate it's on, as laid out. */
export function itemAt(items: CorMenuItem[], x: number, y: number): number | null {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[role=menuitem][data-index]");
  const i = el ? Number(el.dataset.index) : -1;
  return i >= 0 && items[i]?.run ? i : null;
}

/**
 * C.O.R's hold menu (todo 3): rows of plates left of the orb's ? button.
 * Held open by a pointer, the plate the pointer slides onto is hot
 * and letting go picks it; let go on the button and it stays open as a plain
 * menu (click an item, Esc or a tap elsewhere closes). From the keyboard it
 * opens focused on its first item: arrows move, Enter picks, Esc closes.
 * Calm: no rising, it just appears.
 */
export default function CorMenu({
  items,
  hot,
  keyboard,
  onClose,
  width = MAX_W,
  side = "left",
}: {
  /** Which side of the ? the rows run (the touch layout's ? is bottom left: right). */
  side?: "left" | "right";
  items: CorMenuItem[];
  hot: number | null;
  /** How wide the rows may run (px). */
  width?: number;
  /** Opened from the keyboard: focus the first item. */
  keyboard: boolean;
  onClose: (refocus: boolean) => void;
}) {
  const calm = useReducedMotion();
  const playing = useSurveyStore((s) => s.isGameActive);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (keyboard) boxRef.current?.querySelector<HTMLButtonElement>("[role=menuitem]:not([aria-disabled=true])")?.focus();
  }, [keyboard]);

  // A press anywhere else closes it (the ? button handles its own); so does
  // Esc, wherever focus is (and not the game's Escape: disengage)
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element;
      if (!boxRef.current?.contains(t) && !t.closest("[data-cor-button]")) onClose(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      onClose(true);
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onEsc, true);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onEsc, true);
    };
  }, [onClose]);

  const pick = (i: number) => {
    const it = items[i];
    if (!it.run) return;
    onClose(true);
    playCue("menu.pick");
    it.run();
  };

  const onKey = (e: React.KeyboardEvent) => {
    const all = Array.from(boxRef.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]") ?? []);
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    const move = (d: number) => {
      e.preventDefault();
      e.stopPropagation(); // arrows here move focus, not the moth
      all[(at + d + all.length) % all.length]?.focus();
    };
    // The rows run away from the button: that way (or ↓) is the next item
    const away = side === "left" ? "ArrowLeft" : "ArrowRight";
    if (e.key === away || e.key === "ArrowDown") move(1);
    else if (e.key.startsWith("Arrow")) move(-1);
    else if (e.key === "Home") move(-at);
    else if (e.key === "End") move(all.length - 1 - at);
    else if (e.key === "Tab") onClose(false);
  };

  return (
    <div
      ref={boxRef}
      role="menu"
      aria-label="C.O.R"
      onKeyDown={onKey}
      // From the ? button's centre: right edge GAP left of the button, first row level with it
      style={side === "left" ? { right: HALF + GAP, top: -ROW / 2, width } : { left: HALF + GAP, top: -ROW / 2, width }}
      className={cn("absolute flex flex-wrap content-start gap-1", side === "left" && "flex-row-reverse", playing ? "z-50" : "z-40")}
    >
      {items.map((it, i) => {
        const off = !it.run;
        return (
          <motion.button
            key={it.id}
            type="button"
            role="menuitem"
            data-index={i}
            data-orb-button=""
            aria-disabled={off || undefined}
            title={it.hint}
            tabIndex={-1}
            onClick={() => pick(i)}
            // Out from the ?, one after another
            initial={calm ? { opacity: 0 } : { opacity: 0, x: side === "left" ? 16 : -16, scale: 0.8 }}
            animate={{
              opacity: 1,
              x: 0,
              scale: 1,
              transition: { duration: DUR.base, ease: EASE.enter, delay: calm ? 0 : i * 0.035 },
            }}
            exit={{ opacity: 0, transition: { duration: DUR.fast, ease: EASE.exit } }}
            className={cn(
              "projected h-6 whitespace-nowrap border bg-void/70 px-2 py-1 font-mono text-micro uppercase tracking-wide backdrop-blur-xs",
              "transition-[border-color,box-shadow,color] duration-(--duration-fast) ease-(--ease-standard) [--glow-color:var(--color-flame)]",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal",
              off
                ? "cursor-not-allowed border-text-faint/35 text-text-faint"
                : "border-flame/60 text-flame hover:border-flame hover:text-text focus-visible:text-text",
              hot === i && "border-flame text-text shadow-glow-active",
            )}
          >
            {it.label}
            <span className="sr-only">, {it.hint}</span>
          </motion.button>
        );
      })}
    </div>
  );
}

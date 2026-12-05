"use client";

import { useEffect, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/components/shared/lib/utils";
import { DUR, EASE } from "@/components/shared/lib/motion";
import { useCoriMenu, type CoriMenuItem } from "@/components/shared/lib/coriMenu";
import { useSurveyStore } from "@/store/surveyStore";
import { useCoriSite } from "@/components/home/cori/coriSite";
import { pressOrb } from "@/components/game/play/orbInput";
import { playCue, useSound } from "@/components/shared/lib/sound";

/**
 * The stack: items in a column going up from the ? button (44px), the first
 * nearest it, right edges in line with the button's (a fan overlapped its
 * plates once there were more than a few, and put the site's one item far
 * off on phones). From the button's centre: the first row starts BASE up,
 * each ROW tall.
 */
const HALF = 22, BASE = HALF + 8, ROW = 28;
/** Slide-to-pick reaches this far left of the button's centre (px). */
const REACH_LEFT = 220;

/** The menu's items, by where you are. Nearby and the Index are game only. */
export function coriMenuItems(playing: boolean, hushed: boolean, muted: boolean, finaleReady = false, touring = false): CoriMenuItem[] {
  const hush: CoriMenuItem = {
    id: "hush",
    label: hushed ? "Chat" : "Hush",
    hint: hushed ? "She talks again" : "Only when asked",
    run: () => useCoriMenu.getState().toggleHush(),
  };
  const sound: CoriMenuItem = {
    id: "sound",
    label: muted ? "Sound" : "Mute",
    hint: muted ? "Sounds back on" : "No sounds",
    run: () => useSound.getState().toggleMute(),
  };
  if (playing)
    return [
      // Her reward once the Index is complete (label and hint wait on the owner's copy: sheet, Cori · Game)
      ...(finaleReady
        ? [{ id: "finale", label: "Finale", hint: "The whole song", run: () => useCoriMenu.getState().askFinale() }]
        : []),
      // The first-flight tour, while it runs
      ...(touring ? [{ id: "skip", label: "Skip tour", hint: "Fly on your own", run: () => useCoriMenu.getState().skipTour() }] : []),
      // The silk back (was the orb's button 2)
      { id: "recall", label: "Recall", hint: "Silk back", run: () => pressOrb("button2") },
      { id: "hint", label: "Hint", hint: "Where to next", run: () => pressOrb("side") },
      { id: "nearby", label: "Nearby", hint: "Ring what's around", run: () => useCoriMenu.getState().showNearby() },
      { id: "index", label: "Index", hint: "The survey log", run: () => useCoriMenu.getState().setIndexOpen(true) },
      hush,
      sound,
    ];
  // The site: only the tour (owner, 2026-12-04); a tap of ? is how you move down a section
  return [{ id: "tour", label: "Replay tour", hint: "From the welcome", run: () => useCoriSite.getState().start() }];
}


/** The enabled item nearest a pointer at (dx, dy) from the ? button's centre, or null near the centre. */
export function itemAt(items: CoriMenuItem[], dx: number, dy: number): number | null {
  // Letting go on the ? itself, below it, or off to the side picks nothing
  if (Math.hypot(dx, dy) < HALF || dx > HALF + 16 || dx < -REACH_LEFT) return null;
  const up = -dy - BASE;
  if (up < -8) return null;
  const i = Math.min(items.length - 1, Math.max(0, Math.floor(up / ROW)));
  if (up > items.length * ROW + 24) return null; // well past the top
  return items[i].run ? i : null;
}

/**
 * Cori's hold menu (todo 3): a stack of plates rising from the orb's ?
 * button. Held open by a pointer, the row the pointer slides up to is hot
 * and letting go picks it; let go on the button and it stays open as a plain
 * menu (click an item, Esc or a tap elsewhere closes). From the keyboard it
 * opens focused on its first item: arrows move, Enter picks, Esc closes.
 * Calm: no rising, it just appears.
 */
export default function CoriMenu({
  items,
  hot,
  keyboard,
  onClose,
}: {
  items: CoriMenuItem[];
  hot: number | null;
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
      if (!boxRef.current?.contains(t) && !t.closest("[data-cori-button]")) onClose(false);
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
    // The stack goes up: ↑ is the next item, away from the button
    if (e.key === "ArrowUp" || e.key === "ArrowRight") move(1);
    else if (e.key === "ArrowDown" || e.key === "ArrowLeft") move(-1);
    else if (e.key === "Home") move(-at);
    else if (e.key === "End") move(all.length - 1 - at);
    else if (e.key === "Tab") onClose(false);
  };

  return (
    <div
      ref={boxRef}
      role="menu"
      aria-label="Cori"
      onKeyDown={onKey}
      // Centred on the ? button; the items sit around it
      className={cn("absolute top-1/2 left-1/2 size-0", playing ? "z-50" : "z-40")}
    >
      {items.map((it, i) => {
        // Row i: its bottom edge BASE + i·ROW above the button's centre, its right edge on the button's
        const y = -(BASE + i * ROW + ROW / 2);
        const off = !it.run;
        return (
          <motion.button
            key={it.id}
            type="button"
            role="menuitem"
            data-orb-button=""
            aria-disabled={off || undefined}
            title={it.hint}
            tabIndex={-1}
            onClick={() => pick(i)}
            initial={calm ? { opacity: 0 } : { opacity: 0, x: 0, y: 0, scale: 0.6 }}
            animate={{
              opacity: 1,
              x: HALF,
              y,
              scale: 1,
              transition: { duration: DUR.base, ease: EASE.enter, delay: calm ? 0 : i * 0.035 },
            }}
            exit={{ opacity: 0, transition: { duration: DUR.fast, ease: EASE.exit } }}
            style={{ translate: "-100% -50%" }}
            className={cn(
              "projected absolute top-0 left-0 whitespace-nowrap border bg-void/70 px-2 py-1 font-mono text-micro uppercase tracking-wide backdrop-blur-xs",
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

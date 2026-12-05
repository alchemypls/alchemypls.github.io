"use client";

import { useRef, type KeyboardEvent } from "react";
import { cn } from "@/components/shared/lib/utils";
import { useRewrite } from "@/components/shared/lib/useRewrite";
import { PressBurst } from "@/components/shared/ui/effects/PressBurst";
import { ProjLine } from "@/components/shared/ui/effects/ProjLine";
import { Projection } from "@/components/shared/ui/effects/Projection";
import { SECTIONS } from "@/components/home/sections";
import { goToSection } from "@/components/home/sectionNav";

interface StarRailProps {
  activeSection: string;
}

// Rail labels: mono micro caps; rest faint, hover muted, the current section gold (Controls)
const labelClass = (active: boolean) =>
  cn(
    "relative px-1 font-mono text-micro uppercase tracking-wide whitespace-nowrap cursor-pointer pointer-events-auto",
    "transition-colors duration-(--duration-base) ease-(--ease-standard)",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal",
    // 44px hit area on touch (Accessibility)
    "pointer-coarse:before:absolute pointer-coarse:before:-inset-x-1 pointer-coarse:before:-inset-y-4 pointer-coarse:before:content-['']",
    // Phones show dots + only the current label (Responsive); every label from tablet
    active
      ? "text-gold [--glow-color:var(--color-gold)]"
      : "text-text-faint hover:text-text-muted invisible tablet:visible [--glow-color:var(--color-signal)]",
  );

// Stems: gold and glowing under the current section, faint otherwise
const stemClass = (active: boolean) =>
  cn(
    "w-px h-2 transition-colors duration-(--duration-base)",
    active ? "bg-gold shadow-glow-dot [--glow-color:var(--color-gold)]" : "bg-text-faint/40",
  );

// ── The pips: lunar phases ────────────────────────────────────────────────
// The current section is the full moon; the others wane with distance from it
// (gibbous, quarter, crescent, then new: only the faint dark disc), each lit
// on the side facing the current section, as the Moon is lit from the Sun.

const PIP_R = 5.5; // in a 12px box
const LIT = [1, 0.75, 0.5, 0.25, 0]; // by distance from the current section

/** The lit part of a moon, lit on the right; `k` = lit fraction (0 new … 1 full). */
function phasePath(k: number, r = PIP_R): string | null {
  if (k <= 0) return null;
  if (k >= 1) return `M0,${-r} A${r},${r} 0 1 1 0,${r} A${r},${r} 0 1 1 0,${-r} Z`;
  // The bright limb on the right, the terminator (a half ellipse) back up:
  // bulging right for a crescent, left for a gibbous moon
  const rx = Math.abs(1 - 2 * k) * r;
  return `M0,${-r} A${r},${r} 0 0 1 0,${r} A${rx},${r} 0 0 ${k < 0.5 ? 0 : 1} 0,${-r} Z`;
}

/**
 * One pip on the rail: a moon in the phase for its distance from the current
 * section, no outline (its dark side a faint disc, so a new moon still shows).
 * A projected surface (rings, shimmer, the pulse; the moon itself flickers in
 * a dropout); its phase changes when the pulse reaches it. Clicking it goes
 * to its section, like its label (a pointer shortcut: the labels are the
 * tabs keyboards and screen readers use).
 */
function MoonPip({ index, active, onSelect }: { index: number; active: number; onSelect: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const shown = useRewrite(active, ref);
  const d = Math.abs(index - shown);
  const isActive = d === 0;
  const path = phasePath(LIT[Math.min(d, LIT.length - 1)]);
  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-cori-spot={index === active ? "rail" : undefined}
      onClick={onSelect}
      className={cn(
        "relative isolate mx-[3px] size-3 shrink-0 rounded-full transition-colors duration-(--duration-base)",
        "pointer-events-auto cursor-pointer",
        // A bigger hit area than the 12px moon (44px tall on touch)
        "before:absolute before:-inset-2 before:content-[''] pointer-coarse:before:-inset-y-4",
        isActive ? "text-gold shadow-glow-dot [--glow-color:var(--color-gold)]" : "text-text/50 hover:text-text/80",
      )}
    >
      <Projection edge={false} />
      <svg data-flicker="" viewBox="-6 -6 12 12" className="absolute inset-0 size-3 overflow-visible">
        <circle r={PIP_R} fill="currentColor" opacity={0.14} />
        {/* lit on the side facing the current section */}
        {path && <path d={path} fill="currentColor" transform={index > shown ? "scale(-1 1)" : undefined} />}
      </svg>
    </div>
  );
}

/**
 * The rail (Shell): one tab per section, controlling <main id="content">.
 * Arrow keys / Home / End move between sections (selection follows focus);
 * only the current tab is in the tab order. Projected from the orb like the
 * rest of the overlay: a line with gaps for its lunar-phase pips.
 */
export default function StarRail({ activeSection }: StarRailProps) {
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const n = SECTIONS.length;
    let next: number;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = Math.min(n - 1, i + 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = Math.max(0, i - 1);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = n - 1;
    else return;
    e.preventDefault();
    goToSection(SECTIONS[next].id);
    // On phones the other labels are hidden until current: focus after the render
    requestAnimationFrame(() => tabs.current[next]?.focus());
  };

  const tab = (i: number, isActive: boolean, extra: string) => {
    const section = SECTIONS[i];
    return (
      <button
        ref={(el) => {
          tabs.current[i] = el;
        }}
        type="button"
        role="tab"
        id={`rail-${section.id}`}
        aria-selected={isActive}
        aria-controls="content"
        tabIndex={isActive ? 0 : -1}
        onClick={() => goToSection(section.id)}
        onKeyDown={(e) => onKey(e, i)}
        className={cn(labelClass(isActive), extra)}
      >
        {section.rail}
        <PressBurst />
      </button>
    );
  };

  const activeIndex = Math.max(0, SECTIONS.findIndex((x) => x.id === activeSection));

  return (
    <nav aria-label="Sections" data-draw-in="" className="projected fixed top-4 left-1/2 -translate-x-1/2 z-40 pointer-events-none">
      <div className="relative w-[320px] tablet:w-[420px]">

        {/* Grid: one column per section, all aligned */}
        <div role="tablist" aria-label="Sections" aria-orientation="horizontal" className="grid grid-cols-6">
          {SECTIONS.map((section, i) => {
            const isAbove = i % 2 === 0;
            const isActive = activeSection === section.id;

            return (
              <div key={section.id} role="presentation" className="flex flex-col items-center">

                {/* Top label + stem (only for above items) */}
                {isAbove ? (
                  <>
                    {tab(i, isActive, "mb-1")}
                    <ProjLine aria-hidden="true" className={stemClass(isActive)} />
                  </>
                ) : (
                  /* Spacer to match height of label + stem above */
                  <div className="h-[calc(0.5rem+15px)] mb-1" />
                )}

                {/* The line, broken round this section's pip */}
                <div aria-hidden="true" className="my-1 flex w-full items-center">
                  <ProjLine className="h-px flex-1 bg-line" />
                  <MoonPip index={i} active={activeIndex} onSelect={() => goToSection(section.id)} />
                  <ProjLine className="h-px flex-1 bg-line" />
                </div>

                {/* Bottom stem + label (only for below items) */}
                {!isAbove ? (
                  <>
                    <ProjLine aria-hidden="true" className={stemClass(isActive)} />
                    {tab(i, isActive, "mt-1")}
                  </>
                ) : (
                  <div className="h-[calc(0.5rem+15px)] mt-1" />
                )}
              </div>
            );
          })}
        </div>

      </div>
    </nav>
  );
}

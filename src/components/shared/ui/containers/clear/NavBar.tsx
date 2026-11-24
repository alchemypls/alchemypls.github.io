"use client";

import { motion } from "framer-motion";
import { useRef, type KeyboardEvent } from "react";
import { cn } from "@/components/shared/lib/utils";
import { PressBurst } from "@/components/shared/ui/effects/PressBurst";
import { ProjLine } from "@/components/shared/ui/effects/ProjLine";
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

/**
 * The rail (Shell): one tab per section, controlling <main id="content">.
 * Arrow keys / Home / End move between sections (selection follows focus);
 * only the current tab is in the tab order.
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

                {/* Dot on the line */}
                <div aria-hidden="true" data-cori-spot={isActive ? "rail" : undefined} className="relative my-1">
                  <ProjLine
                    className={cn(
                      "w-1.5 h-1.5 rounded-full",
                      isActive ? "bg-gold" : "bg-text/35",
                    )}
                  />
                  {isActive && (
                    <motion.div
                      layoutId="active-dot"
                      className="absolute inset-0 w-1.5 h-1.5 rounded-full bg-gold scale-125 shadow-glow-active [--glow-color:var(--color-gold)]"
                      transition={{ type: "spring", stiffness: 300, damping: 30 }}
                    />
                  )}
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

        {/* Horizontal line connecting all dots */}
        <ProjLine aria-hidden="true" className="absolute left-0 right-0 h-px bg-line" style={{ top: "50%" }} />

      </div>
    </nav>
  );
}

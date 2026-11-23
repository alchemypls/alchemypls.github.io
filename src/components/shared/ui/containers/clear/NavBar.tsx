"use client";

import { motion, MotionValue } from "framer-motion";
import { cn } from "@/components/shared/lib/utils";
import { scrollBehavior } from "@/components/shared/lib/motion";
import { PressBurst } from "@/components/shared/ui/effects/PressBurst";

interface StarRailProps {
  activeSection: string;
  scrollProgress: MotionValue<number>;
}

const SECTIONS = ["about", "work", "skills", "projects", "osc", "play"];
const LABELS: Record<string, string> = {
  about: "ABOUT ME",
  work: "WORK EXP",
  skills: "SKILLS/SCHOOL",
  projects: "PROJECTS",
  osc: "OSC",
  play: "PLAY GAME"
};

// Rail labels: mono micro caps; rest faint, hover muted, the current section gold (Controls)
const labelClass = (active: boolean) =>
  cn(
    "relative px-1 font-mono text-micro uppercase tracking-wide whitespace-nowrap cursor-pointer pointer-events-auto",
    "transition-colors duration-(--duration-base) ease-(--ease-standard)",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal",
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

function goTo(i: number) {
  const container = document.querySelector(".overflow-y-auto");
  if (!container) return;
  const maxScroll = container.scrollHeight - container.clientHeight;
  const targetTop = (i / (SECTIONS.length - 1)) * maxScroll;
  container.scrollTo({ top: targetTop, behavior: scrollBehavior() });
}

export default function StarRail({ activeSection }: StarRailProps) {
  return (
    <div className="projected fixed top-4 left-1/2 -translate-x-1/2 z-40 pointer-events-none">
      <div className="relative w-[320px] tablet:w-[420px]">

        {/* Grid: one column per section, all aligned */}
        <div className="grid grid-cols-6">
          {SECTIONS.map((section, i) => {
            const isAbove = i % 2 === 0;
            const isActive = activeSection === section;

            return (
              <div key={section} className="flex flex-col items-center">

                {/* Top label + stem (only for above items) */}
                {isAbove ? (
                  <>
                    <button onClick={() => goTo(i)} aria-current={isActive || undefined} className={cn(labelClass(isActive), "mb-1")}>
                      {LABELS[section]}
                      <PressBurst />
                    </button>
                    <div className={stemClass(isActive)} />
                  </>
                ) : (
                  /* Spacer to match height of label + stem above */
                  <div className="h-[calc(0.5rem+15px)] mb-1" />
                )}

                {/* Dot on the line */}
                <div className="relative my-1">
                  <div
                    className={cn(
                      "w-1.5 h-1.5 rounded-full transition-colors duration-(--duration-base)",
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
                    <div className={stemClass(isActive)} />
                    <button onClick={() => goTo(i)} aria-current={isActive || undefined} className={cn(labelClass(isActive), "mt-1")}>
                      {LABELS[section]}
                      <PressBurst />
                    </button>
                  </>
                ) : (
                  <div className="h-[calc(0.5rem+15px)] mt-1" />
                )}
              </div>
            );
          })}
        </div>

        {/* Horizontal line connecting all dots */}
        <div className="absolute left-0 right-0 h-px bg-line" style={{ top: "50%" }} />

      </div>
    </div>
  );
}

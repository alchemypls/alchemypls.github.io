"use client";

import { motion, MotionValue } from "framer-motion";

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

export default function StarRail({ activeSection }: StarRailProps) {
  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-40 pointer-events-none">
      <div className="relative w-[320px] md:w-[420px]">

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
                    <motion.button
                      onClick={() => {
                        const container = document.querySelector('.overflow-y-auto');
                        if (container) {
                           const maxScroll = container.scrollHeight - container.clientHeight;
                           const targetTop = (i / (SECTIONS.length - 1)) * maxScroll;
                           container.scrollTo({ top: targetTop, behavior: "smooth" });
                        }
                      }}
                      animate={{
                        opacity: isActive ? 1 : 0.35,
                        color: isActive ? "#00ffff" : "#ffffff",
                      }}
                      className="text-[6px] md:text-[8px] uppercase tracking-[0.15em] font-medium whitespace-nowrap cursor-pointer hover:text-cyan-200 transition-colors mb-0.5 pointer-events-auto"
                    >
                      {LABELS[section]}
                    </motion.button>
                    <motion.div
                      animate={{
                        backgroundColor: isActive ? "#00ffff" : "rgba(255,255,255,0.12)",
                        boxShadow: isActive ? "0 0 6px #00ffff" : "none",
                      }}
                      className="w-px h-2"
                    />
                  </>
                ) : (
                  /* Spacer to match height of label + stem above */
                  <div className="h-[calc(0.5rem+2px)] mb-0.5" />
                )}

                {/* Dot on the line */}
                <div className="relative my-0.5">
                  <motion.div
                    animate={{
                      backgroundColor: isActive ? "#00ffff" : "rgba(255,255,255,0.25)",
                      boxShadow: isActive ? "0 0 8px #00ffff" : "none",
                      scale: isActive ? 1.3 : 1,
                    }}
                    className="w-1.5 h-1.5 rounded-full"
                  />
                  {isActive && (
                    <motion.div
                      layoutId="active-dot"
                      className="absolute inset-0 w-1.5 h-1.5 bg-cyan-400 rounded-full"
                      transition={{ type: "spring", stiffness: 300, damping: 30 }}
                    />
                  )}
                </div>

                {/* Bottom stem + label (only for below items) */}
                {!isAbove ? (
                  <>
                    <motion.div
                      animate={{
                        backgroundColor: isActive ? "#00ffff" : "rgba(255,255,255,0.12)",
                        boxShadow: isActive ? "0 0 6px #00ffff" : "none",
                      }}
                      className="w-px h-2"
                    />
                    <motion.button
                      onClick={() => {
                        const container = document.querySelector('.overflow-y-auto');
                        if (container) {
                           const maxScroll = container.scrollHeight - container.clientHeight;
                           const targetTop = (i / (SECTIONS.length - 1)) * maxScroll;
                           container.scrollTo({ top: targetTop, behavior: "smooth" });
                        }
                      }}
                      animate={{
                        opacity: isActive ? 1 : 0.35,
                        color: isActive ? "#00ffff" : "#ffffff",
                      }}
                      className="text-[6px] md:text-[8px] uppercase tracking-[0.15em] font-medium whitespace-nowrap cursor-pointer hover:text-cyan-200 transition-colors mt-0.5 pointer-events-auto"
                    >
                      {LABELS[section]}
                    </motion.button>
                  </>
                ) : (
                  <div className="h-[calc(0.5rem+2px)] mt-0.5" />
                )}
              </div>
            );
          })}
        </div>

        {/* Horizontal line connecting all dots */}
        <div
          className="absolute left-0 right-0 h-px bg-white/15"
          style={{
            top: "50%",
          }}
        />

      </div>
    </div>
  );
}

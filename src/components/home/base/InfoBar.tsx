"use client";

import { useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/shared/ui/Button";
import { useSurveyStore } from "@/store/surveyStore";
import type { OrbContent } from "@/components/home/pages/types";
import { sectionById } from "@/components/home/sections";
import { DUR, EASE } from "@/components/shared/lib/motion";

interface InfoBarProps {
  activeSection: string;
  orbContent: OrbContent;
}

export default function InfoBar({ activeSection, orbContent }: InfoBarProps) {
  const setGameActive = useSurveyStore((state) => state.setGameActive);
  const isGameActive = useSurveyStore((state) => state.isGameActive);

  // Back from the game: focus returns to LAUNCH SHIP, where it left
  const launchRef = useRef<HTMLButtonElement | HTMLAnchorElement>(null);
  const wasPlaying = useRef(false);
  useEffect(() => {
    if (wasPlaying.current && !isGameActive) requestAnimationFrame(() => launchRef.current?.focus());
    wasPlaying.current = isGameActive;
  }, [isGameActive]);

  return (
    // Wraps before the orb stick and its side button (edge + orb + 52 + a gap)
    <div className="projected fixed left-3 bottom-3 tablet:left-6 tablet:bottom-6 desktop:left-12 desktop:bottom-12 pointer-events-auto z-40 max-w-[calc(100vw-224px)] tablet:max-w-[calc(100vw-288px)] desktop:max-w-[calc(100vw-372px)]">
      <AnimatePresence mode="wait">
        <motion.div
          key={activeSection}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20, transition: { duration: DUR.base, ease: EASE.exit } }}
          transition={{ duration: DUR.enter, ease: EASE.enter }}
          className="flex flex-col gap-2 items-start text-left"
        >
          <div className="font-mono text-signal text-micro tablet:text-small tracking-spread uppercase">
            {orbContent.date}
          </div>
          {/* The section's h1 is in <main>; this big readout repeats it for the eye */}
          <p aria-hidden="true" className="font-display text-display desktop:text-hero font-bold uppercase tracking-wide leading-tight text-text">
            {sectionById(activeSection)?.title}
          </p>

          {orbContent.role == null ? (
            <div className="mt-3">
              {/* The launch is alive: it glows at rest */}
              <Button
                ref={launchRef}
                variant="action"
                size="lg"
                onClick={() => setGameActive(true)}
                className="min-w-[120px] tablet:min-w-[200px] shadow-glow-active"
              >
                LAUNCH SHIP
              </Button>
            </div>
          ) : (
            <>
              <div className="w-16 tablet:w-24 h-0.5 bg-signal/50 mb-1" />
              <p className="text-text font-display font-semibold text-body tablet:text-title">
                {orbContent.role}
              </p>
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

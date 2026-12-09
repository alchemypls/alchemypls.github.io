"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/shared/ui/Button";
import { ProjLine } from "@/components/shared/ui/effects/ProjLine";
import { useSurveyStore } from "@/store/surveyStore";
import { useOpening } from "@/components/home/opening/openingStore";
import { getSectionContent } from "@/components/home/pages";
import { sectionById, type SectionId } from "@/components/home/sections";
import { useRewrite } from "@/components/shared/lib/useRewrite";

/** The info readout, bottom-left: rewritten in place when the pulse reaches it (Projection). */
export default function InfoBar({ activeSection }: { activeSection: SectionId }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const shown = useRewrite(activeSection, boxRef);
  const orbContent = getSectionContent(shown).orbContent;
  const setGameActive = useSurveyStore((state) => state.setGameActive);
  const isGameActive = useSurveyStore((state) => state.isGameActive);
  // Play waits for the sky: without it the game has nothing to draw on (Codex's audit, 2026-12-09)
  const skyReady = useOpening((s) => s.skyReady);

  // Back from the game: focus returns to PLAY, where it left
  const launchRef = useRef<HTMLButtonElement | HTMLAnchorElement>(null);
  const wasPlaying = useRef(false);
  useEffect(() => {
    if (wasPlaying.current && !isGameActive) requestAnimationFrame(() => launchRef.current?.focus());
    wasPlaying.current = isGameActive;
  }, [isGameActive]);

  return (
    // Wraps before the orb stick and its side button (edge + orb + 52 + a gap)
    <div data-draw-in="" className="projected fixed left-3 bottom-3 tablet:left-6 tablet:bottom-6 desktop:left-12 desktop:bottom-12 pointer-events-auto z-40 max-w-[calc(100vw-224px)] tablet:max-w-[calc(100vw-288px)] desktop:max-w-[calc(100vw-372px)]">
        <div ref={boxRef} data-info="" className="flex flex-col gap-2 items-start text-left">
          <div className="font-mono text-signal text-micro tablet:text-small tracking-spread uppercase">
            {orbContent.date}
          </div>
          {/* The section's h1 is in <main>; this big readout repeats it for the eye */}
          <p aria-hidden="true" className="font-display text-display desktop:text-hero font-bold uppercase tracking-wide leading-tight text-text">
            {sectionById(shown)?.title}
          </p>

          {orbContent.role == null ? (
            <div className="mt-3">
              {/* The launch is alive: it glows at rest */}
              <Button
                ref={launchRef}
                data-cor-spot="launch"
                variant="action"
                size="lg"
                onClick={() => setGameActive(true)}
                disabled={!skyReady}
                className="min-w-[120px] tablet:min-w-[200px] shadow-glow-active"
              >
                PLAY
              </Button>
            </div>
          ) : (
            <>
              <ProjLine aria-hidden="true" className="w-16 tablet:w-24 h-0.5 bg-signal/50 mb-1" />
              <p className="text-text font-display font-semibold text-body tablet:text-title">
                {orbContent.role}
              </p>
            </>
          )}
        </div>
    </div>
  );
}

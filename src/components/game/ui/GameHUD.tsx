'use client';

import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { useSurveyStore } from '@/store/surveyStore';
import { Button } from '@/components/shared/ui/Button';
import { Plate } from '@/components/shared/ui/containers/Frame';
import CorBubble from '@/components/game/cor/CorBubble';
import { DUR, EASE } from '@/components/shared/lib/motion';
import dynamic from 'next/dynamic';

// The survey Index (opened from C.O.R's menu); loaded with the game, not the site
const IndexScreen = dynamic(() => import('@/components/game/index/IndexScreen'), { ssr: false });

// Dev controls (dev builds only, not designed): quiet sm Buttons on a Plate
/** Dev-only HUD (not part of the design): only in `next dev`. */
const DEV = process.env.NODE_ENV === "development";
const DEV_LABEL = 'font-mono text-micro tracking-spaced text-text-faint uppercase w-12';

export default function GameHUD() {
  const scannedNodeIds = useSurveyStore((s) => s.scannedNodeIds);
  const setGameActive = useSurveyStore((s) => s.setGameActive);
  const devZoom = useSurveyStore((s) => s.devZoom);
  const setDevZoom = useSurveyStore((s) => s.setDevZoom);
  const unlockedConstellations = useSurveyStore((s) => s.unlockedConstellations);
  const unlockConstellation = useSurveyStore((s) => s.unlockConstellation);
  const resetProgress = useSurveyStore((s) => s.resetProgress);
  const showZoneLines = useSurveyStore((s) => s.showZoneLines);
  const toggleZoneLines = useSurveyStore((s) => s.toggleZoneLines);
  // The finale: everything but Disengage stands back
  const showtime = useSurveyStore((s) => s.showtime);

  // Focus comes here from PLAY (the shell goes inert), on the HUD rather
  // than on Disengage so a stray Enter / Space doesn't end the flight
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true });
  }, []);

  // Esc disengages. No confirm: nothing is lost (the moth resumes where it
  // left off and the art is saved as it's made)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) setGameActive(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setGameActive]);

  const ALL_CONSTELLATIONS = ['And','Peg','Psc','Cet','Ari','Tri','Cas','Per','Aqr','Scl','Phe','PsA','Gru'];
  const nextConstellation = ALL_CONSTELLATIONS.find(c => !unlockedConstellations.includes(c));

  return (
    <motion.div
      ref={rootRef}
      tabIndex={-1}
      role="region"
      aria-label="Game"
      className="fixed inset-0 z-50 pointer-events-none outline-none"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: DUR.slow, delay: DUR.scene, ease: EASE.enter } }}
      exit={{ opacity: 0, transition: { duration: DUR.base, ease: EASE.exit } }}
    >
      {/* Top bar */}
      {/* Disengage sits where the comms plate was */}
      <div className="absolute top-0 left-0 right-0 flex items-start justify-end pt-3 px-3 tablet:pt-6 tablet:px-6 desktop:px-12">

        {/* Exit button */}
        <div className="pointer-events-auto">
          <Button variant="quiet" size="md" onClick={() => setGameActive(false)}>
            ← <span className="tablet:hidden">Exit</span>
            <span className="hidden tablet:inline">Disengage</span>
          </Button>
        </div>
      </div>

      {/* Dev builds only (Shell): the dev controls, the controls hint and progress */}
      {DEV && !showtime && <Plate className="absolute bottom-16 left-3 tablet:left-6 desktop:left-12 pointer-events-auto flex flex-col gap-2">
        {/* Zoom */}
        <div className="flex items-center gap-2">
          <span className={DEV_LABEL}>Zoom</span>
          <Button size="sm" aria-label="Zoom out" onClick={() => setDevZoom(Math.max(5, devZoom - 5))}>−</Button>
          <span className="font-mono text-micro text-text-muted w-6 text-center">{devZoom}</span>
          <Button size="sm" aria-label="Zoom in" onClick={() => setDevZoom(devZoom + 5)}>+</Button>
        </div>

        {/* Zone lines toggle */}
        <div className="flex items-center gap-2">
          <span className={DEV_LABEL}>Lines</span>
          <Button size="sm" aria-pressed={showZoneLines} onClick={toggleZoneLines}>
            {showZoneLines ? 'On' : 'Off'}
          </Button>
        </div>

        {/* Unlock */}
        <div className="flex items-center gap-2">
          <span className={DEV_LABEL}>Unlock</span>
          <Button size="sm" onClick={() => nextConstellation && unlockConstellation(nextConstellation)} disabled={!nextConstellation}>
            {nextConstellation ?? 'All'}
          </Button>
          <span className="font-mono text-micro text-text-muted">{unlockedConstellations.length}/{ALL_CONSTELLATIONS.length}</span>
          <Button size="sm" onClick={resetProgress} disabled={unlockedConstellations.length === 0}>
            Reset
          </Button>
        </div>
      </Plate>}

      {/* C.O.R, riding on the butterfly (quiet once the finale's music plays) */}
      {/* In the finale too: their exchange before the music (she's silent once it plays) */}
      <CorBubble />

      {/* The survey Index, over the sky (the game keeps running) */}
      {!showtime && <IndexScreen />}

      {DEV && !showtime && <div className="absolute bottom-0 left-0 right-0 flex items-end justify-between p-3 tablet:p-6 desktop:p-12">
        {/* Controls hint */}
        <div className="font-mono text-micro tracking-spaced text-text-faint uppercase leading-relaxed">
          WASD · move · Shift · thrust · hold LMB / space · silk · RMB / R · recall · C · ask C.O.R
        </div>

        {/* Progress */}
        <div className="text-right">
          <span className="font-mono text-micro tracking-spaced text-text-faint uppercase">
            {scannedNodeIds.length} nodes scanned
          </span>
        </div>
      </div>}

    </motion.div>
  );
}

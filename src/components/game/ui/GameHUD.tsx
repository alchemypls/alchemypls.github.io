'use client';

import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { useSurveyStore } from '@/store/surveyStore';
import { Button } from '@/components/shared/ui/Button';
import CorBubble from '@/components/game/cor/CorBubble';
import { MuteToggle } from '@/components/shared/ui/MuteToggle';
import { DUR, EASE } from '@/components/shared/lib/motion';
import dynamic from 'next/dynamic';

// The survey Index (opened from C.O.R's menu); loaded with the game, not the site
const IndexScreen = dynamic(() => import('@/components/game/index/IndexScreen'), { ssr: false });

/** Dev builds only (`next dev`): the progress line. */
const DEV = process.env.NODE_ENV === "development";

export default function GameHUD() {
  const scannedNodeIds = useSurveyStore((s) => s.scannedNodeIds);
  const setGameActive = useSurveyStore((s) => s.setGameActive);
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
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <Button variant="quiet" size="md" onClick={() => setGameActive(false)}>
            ← <span className="tablet:hidden">Exit</span>
            <span className="hidden tablet:inline">Disengage</span>
          </Button>
          {/* Mute, under Disengage (owner, 2026-12-09) */}
          <MuteToggle />
        </div>
      </div>

      {/* C.O.R, riding on the butterfly (quiet once the finale's music plays) */}
      {/* In the finale too: their exchange before the music (she's silent once it plays) */}
      <CorBubble />

      {/* The survey Index, over the sky (the game keeps running) */}
      {!showtime && <IndexScreen />}

      {/* Progress, bottom left (dev builds only), clear of the orb (owner, 2026-12-09: the
          dev controls and the keys hint are gone) */}
      {DEV && !showtime && <div className="absolute bottom-0 left-0 p-3 tablet:p-6 desktop:p-12">
        <span className="font-mono text-micro tracking-spaced text-text-faint uppercase">
          {scannedNodeIds.length} nodes scanned
        </span>
      </div>}

    </motion.div>
  );
}

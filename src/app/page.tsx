'use client';

import dynamic from 'next/dynamic';
import { AnimatePresence, MotionConfig } from 'framer-motion';
import OrreryNavigation from '@/components/home/base/Navigation';
import GameHUD from '@/components/game/ui/GameHUD';
import OrbStick from '@/components/home/base/OrbStick';
import { ProjectionDefs } from '@/components/shared/ui/effects/Projection';
import Opening from '@/components/home/opening/Opening';
import { useOpening } from '@/components/home/opening/openingStore';
import SiteCor from '@/components/home/cor/SiteCor';
import { useSurveyStore } from '@/store/surveyStore';
import { useEffect } from 'react';
import { initSound, loadSavedMute } from '@/components/shared/lib/sound';
import { loadSavedHush } from '@/components/shared/lib/corMenu';

const Scene = dynamic(() => import('@/components/game/Scene'), { ssr: false });

export default function Home() {
  const isGameActive = useSurveyStore((state) => state.isGameActive);
  // No WebGL (the Opening checks): no sky to mount, the site shows on the void
  const noSky = useOpening((s) => s.noSky);
  // Sound wakes on the visitor's first click or key (browsers hold it till then).
  // The saved mute and hush are read here, after the first draw (hydration)
  useEffect(() => {
    loadSavedMute();
    loadSavedHush();
    initSound();
  }, []);

  return (
    // Calm: framer-motion follows the visitor's reduced-motion setting everywhere
    <MotionConfig reducedMotion="user">
      <div className="relative w-full h-screen overflow-hidden bg-void">
        {/* Game canvas — always fullscreen behind everything. In homepage mode the camera
            pulls back to a wide overview; in game mode it follows the ship up close. */}
        {/* The sky is a picture: hidden from screen readers (Play's <main> describes the game) */}
        <div aria-hidden="true" className={`fixed inset-0 ${isGameActive ? 'z-40' : 'z-0'}`}>
          {!noSky && <Scene />}
        </div>

        {/* The home shell: fades out while the game runs, back on Disengage */}
        <OrreryNavigation hidden={isGameActive} />

        {/* The projection's filters and clock (the orb is its source) */}
        <ProjectionDefs />

        {/* The orb stick: the controller on the site and in the game */}
        <OrbStick />

        {/* The Opening: the transmitter holds until the site is ready, then docks */}
        <Opening />

        {/* C.O.R on the site: the guide (her game self flies in play) */}
        <SiteCor />

        {/* Game HUD: fades in after the shell has gone */}
        <AnimatePresence>{isGameActive && <GameHUD key="hud" />}</AnimatePresence>
      </div>
    </MotionConfig>
  );
}

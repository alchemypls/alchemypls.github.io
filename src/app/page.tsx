'use client';

import dynamic from 'next/dynamic';
import OrreryNavigation from '@/components/home/base/Navigation';
import GameHUD from '@/components/game/ui/GameHUD';
import { useSurveyStore } from '@/store/surveyStore';

const Scene = dynamic(() => import('@/components/game/Scene'), { ssr: false });

export default function Home() {
  const isGameActive = useSurveyStore((state) => state.isGameActive);

  return (
    <main className="relative w-full h-screen overflow-hidden bg-black">
      {/* Game canvas — always fullscreen behind everything. In homepage mode the camera
          pulls back to a wide overview; in game mode it follows the ship up close. */}
      <div className={`fixed inset-0 ${isGameActive ? 'z-40' : 'z-0'}`}>
        <Scene />
      </div>

      {/* Orrery UI — hides when game is active */}
      {!isGameActive && <OrreryNavigation />}

      {/* Game HUD — only when game is active */}
      {isGameActive && <GameHUD />}
    </main>
  );
}

"use client";

import { motion, MotionValue, useTransform } from "framer-motion";
import { useRef, useCallback, useState } from "react";
import ReceiverDiamond from "@/components/shared/ui/containers/gem/Diamond";
import { useSurveyStore } from "@/store/surveyStore";
import type { OrbContent } from "@/components/home/pages/types";

interface ContentOrbProps {
  activeSection: string;
  scrollProgress: MotionValue<number>;
  onScrollTo?: (progress: number) => void;
  orbContent: OrbContent;
}

export default function ContentOrb({ activeSection, scrollProgress, onScrollTo, orbContent }: ContentOrbProps) {
  const setGameActive = useSurveyStore((state) => state.setGameActive);
  const isGameActive = useSurveyStore((state) => state.isGameActive);
  const orbRef = useRef<HTMLDivElement>(null);
  const isDragging = useRef(false);
  const [dragging, setDragging] = useState(false);

  // Rotation: scroll [0,1] → rotation [15°, 90°]
  const smoothRotation = useTransform(scrollProgress, [0, 1], [15, 90]);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (!onScrollTo || !orbRef.current) return;
    isDragging.current = true;
    setDragging(true);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    e.preventDefault();
  }, [onScrollTo]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!isDragging.current || !onScrollTo || !orbRef.current) return;

    const rect = orbRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    const angle = Math.atan2(e.clientY - centerY, e.clientX - centerX) * (180 / Math.PI);
    const normalizedAngle = ((angle % 360) + 360) % 360;
    const progress = (normalizedAngle - 195) / 75;
    onScrollTo(Math.max(0, Math.min(1, progress)));
  }, [onScrollTo]);

  const wasDragging = useRef(false);

  const handlePointerUp = useCallback(() => {
    wasDragging.current = isDragging.current;
    isDragging.current = false;
    setDragging(false);
  }, []);

  return (
    <>
      {/* Orb — bottom-right, clipped at corner */}
      <div ref={orbRef} className="fixed w-[clamp(300px,45vw,700px)] aspect-square -right-[clamp(6rem,22vw,14rem)] -bottom-[clamp(6rem,22vw,14rem)] pointer-events-none z-30 flex items-center justify-center">
        <motion.div
          className="relative w-full h-full flex items-center justify-center"
          style={{ rotateZ: smoothRotation }}
        >
          {/* Outer Ring */}
          <div className="absolute inset-0 border border-signal/40 rounded-full border-dashed motion-safe:animate-[spin_60s_linear_infinite]" />

          {/* Middle Ring */}
          <div className="absolute inset-12 tablet:inset-24 border border-signal/50 rounded-full" />

          {/* Receiver Port */}
          <div
            className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1/2 flex items-center justify-center z-50 ml-1 touch-none"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <ReceiverDiamond
              activeSection={activeSection}
              onLaunch={() => {
                if (!wasDragging.current) setGameActive(true);
              }}
              isGameActive={isGameActive}
              alive={dragging}
            />
          </div>
        </motion.div>
      </div>
    </>
  );
}

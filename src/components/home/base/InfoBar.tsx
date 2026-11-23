"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/shared/ui/containers/gem/Button";
import { useSurveyStore } from "@/store/surveyStore";
import type { OrbContent } from "@/components/home/pages/types";

interface InfoBarProps {
  activeSection: string;
  orbContent: OrbContent;
}

export default function InfoBar({ activeSection, orbContent }: InfoBarProps) {
  const setGameActive = useSurveyStore((state) => state.setGameActive);

  return (
    <div className="fixed left-6 bottom-8 md:left-12 md:bottom-12 pointer-events-auto z-40">
      <AnimatePresence mode="wait">
        <motion.div
          key={activeSection}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.3 }}
          className="flex flex-col gap-1.5 items-start text-left"
        >
          <div className="text-cyan-400 text-[10px] md:text-xs tracking-[0.4em] uppercase">
            {orbContent.date}
          </div>
          <h2 className="text-2xl md:text-5xl font-black tracking-wider text-white">
            {orbContent.title}
          </h2>

          {orbContent.role == null ? (
            <div className="mt-3">
              <Button
                variant="primary"
                size="lg"
                glow
                onClick={() => setGameActive(true)}
                className="min-w-[120px] md:min-w-[200px]"
              >
                LAUNCH SHIP
              </Button>
            </div>
          ) : (
            <>
              <div className="w-16 md:w-24 h-0.5 bg-cyan-500/50 mb-1" />
              <h3 className="text-white/80 font-display text-sm md:text-lg">
                {orbContent.role}
              </h3>
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

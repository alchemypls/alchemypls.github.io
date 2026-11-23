'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { useSurveyStore } from '@/store/surveyStore';
import { Button } from '@/components/shared/ui/containers/gem/Button';
import CoriBubble from '@/components/game/cori/CoriBubble';

const SCANNER_LABELS: Record<string, string> = {
  far: 'NO SIGNAL',
  close: 'SIGNAL DETECTED',
  scannable: 'TARGET IN RANGE',
  complete: 'SCAN COMPLETE',
};

const SCANNER_COLORS: Record<string, string> = {
  far: 'text-white/30',
  close: 'text-yellow-400/80',
  scannable: 'text-cyan-400',
  complete: 'text-emerald-400',
};

export default function GameHUD() {
  const scannerState = useSurveyStore((s) => s.scannerState);
  const scannedNodeIds = useSurveyStore((s) => s.scannedNodeIds);
  const setGameActive = useSurveyStore((s) => s.setGameActive);
  const devZoom = useSurveyStore((s) => s.devZoom);
  const setDevZoom = useSurveyStore((s) => s.setDevZoom);
  const unlockedConstellations = useSurveyStore((s) => s.unlockedConstellations);
  const unlockConstellation = useSurveyStore((s) => s.unlockConstellation);
  const resetProgress = useSurveyStore((s) => s.resetProgress);
  const showZoneLines = useSurveyStore((s) => s.showZoneLines);
  const toggleZoneLines = useSurveyStore((s) => s.toggleZoneLines);

  const ALL_CONSTELLATIONS = ['And','Peg','Psc','Cet','Ari','Tri','Cas','Per','Aqr','Scl','Phe','PsA','Gru'];
  const nextConstellation = ALL_CONSTELLATIONS.find(c => !unlockedConstellations.includes(c));

  return (
    <motion.div
      className="fixed inset-0 z-50 pointer-events-none"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.6 }}
    >
      {/* Top bar */}
      <div className="absolute top-0 left-0 right-0 flex items-start justify-between p-4 md:p-6">

        {/* Scanner */}
        <div className="flex flex-col gap-2">
          <div className="flex flex-col gap-0.5">
            <span className="text-[9px] tracking-[0.35em] text-white/30 uppercase">Scanner</span>
            <AnimatePresence mode="wait">
              <motion.span
                key={scannerState}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2 }}
                className={`text-[10px] tracking-[0.25em] uppercase font-display ${SCANNER_COLORS[scannerState]}`}
              >
                {SCANNER_LABELS[scannerState]}
              </motion.span>
            </AnimatePresence>
          </div>
        </div>

        {/* Exit button */}
        <div className="pointer-events-auto">
          <Button variant="ghost" size="sm" onClick={() => setGameActive(false)}>
            ← Disengage
          </Button>
        </div>
      </div>

      {/* Dev controls */}
      <div className="absolute bottom-16 left-4 pointer-events-auto flex flex-col gap-2">
        {/* Zoom */}
        <div className="flex items-center gap-2">
          <span className="text-[9px] tracking-[0.25em] text-white/30 uppercase w-12">Zoom</span>
          <button
            className="w-6 h-6 text-white/50 hover:text-white border border-white/20 hover:border-white/40 text-sm leading-none"
            onClick={() => setDevZoom(Math.max(5, devZoom - 5))}
          >−</button>
          <span className="text-[10px] text-white/40 w-6 text-center">{devZoom}</span>
          <button
            className="w-6 h-6 text-white/50 hover:text-white border border-white/20 hover:border-white/40 text-sm leading-none"
            onClick={() => setDevZoom(devZoom + 5)}
          >+</button>
        </div>

        {/* Zone lines toggle */}
        <div className="flex items-center gap-2">
          <span className="text-[9px] tracking-[0.25em] text-white/30 uppercase w-12">Lines</span>
          <button
            className={`px-2 h-6 border text-[9px] tracking-widest uppercase leading-none ${
              showZoneLines
                ? 'text-white/50 border-white/20 hover:text-white hover:border-white/40'
                : 'text-white/20 border-white/10 hover:text-white/40'
            }`}
            onClick={toggleZoneLines}
          >
            {showZoneLines ? 'On' : 'Off'}
          </button>
        </div>

        {/* Unlock */}
        <div className="flex items-center gap-2">
          <span className="text-[9px] tracking-[0.25em] text-white/30 uppercase w-12">Unlock</span>
          <button
            className="px-2 h-6 text-white/50 hover:text-cyan-400 border border-white/20 hover:border-cyan-400/40 text-[9px] tracking-widest uppercase leading-none disabled:opacity-20 disabled:cursor-not-allowed"
            onClick={() => nextConstellation && unlockConstellation(nextConstellation)}
            disabled={!nextConstellation}
          >
            {nextConstellation ?? 'All'}
          </button>
          <span className="text-[9px] text-white/20">{unlockedConstellations.length}/{ALL_CONSTELLATIONS.length}</span>
          <button
            className="px-2 h-6 text-white/30 hover:text-red-400 border border-white/10 hover:border-red-400/40 text-[9px] tracking-widest uppercase leading-none disabled:opacity-20 disabled:cursor-not-allowed"
            onClick={resetProgress}
            disabled={unlockedConstellations.length === 0}
          >
            Reset
          </button>
        </div>
      </div>

      {/* C.O-R.I, riding on the butterfly */}
      <CoriBubble />

      {/* Bottom bar */}
      <div className="absolute bottom-0 left-0 right-0 flex items-end justify-between p-4 md:p-6">
        {/* Controls hint */}
        <div className="text-[9px] tracking-[0.2em] text-white/20 uppercase leading-relaxed">
          WASD · move · Shift · thrust · hold LMB / space · silk · RMB / R · recall · C · ask C.O-R.I
        </div>

        {/* Progress */}
        <div className="text-right">
          <span className="text-[9px] tracking-[0.25em] text-white/25 uppercase">
            {scannedNodeIds.length} nodes scanned
          </span>
        </div>
      </div>

    </motion.div>
  );
}

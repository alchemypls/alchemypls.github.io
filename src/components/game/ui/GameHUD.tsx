'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { useSurveyStore } from '@/store/surveyStore';
import { Button } from '@/components/shared/ui/containers/gem/Button';
import CoriBubble from '@/components/game/cori/CoriBubble';
import { DUR, EASE } from '@/components/shared/lib/motion';

const SCANNER_LABELS: Record<string, string> = {
  far: 'NO SIGNAL',
  close: 'SIGNAL DETECTED',
  scannable: 'TARGET IN RANGE',
  complete: 'SCAN COMPLETE',
};

const SCANNER_COLORS: Record<string, string> = {
  far: 'text-text-faint',
  close: 'text-gold',
  scannable: 'text-signal',
  complete: 'text-signal',
};

// Dev controls (dev builds only, not designed): quiet line buttons on the tokens
const DEV_BTN =
  'border border-line hover:border-text-faint text-text-muted hover:text-text leading-none ' +
  'transition-colors duration-(--duration-fast) ease-(--ease-standard) ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal';
const DEV_LABEL = 'font-mono text-micro tracking-spaced text-text-faint uppercase w-12';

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
      transition={{ duration: DUR.slow, ease: EASE.enter }}
    >
      {/* Top bar */}
      <div className="absolute top-0 left-0 right-0 flex items-start justify-between p-3 tablet:p-6 desktop:p-12">

        {/* Scanner */}
        <div className="flex flex-col gap-2">
          <div className="flex flex-col gap-1">
            <span className="font-mono text-micro tracking-spread text-text-faint uppercase">Scanner</span>
            <AnimatePresence mode="wait">
              <motion.span
                key={scannerState}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4, transition: { duration: DUR.fast, ease: EASE.exit } }}
                transition={{ duration: DUR.base, ease: EASE.enter }}
                className={`font-mono text-micro tracking-spaced uppercase ${SCANNER_COLORS[scannerState]}`}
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
      <div className="absolute bottom-16 left-3 tablet:left-6 desktop:left-12 pointer-events-auto flex flex-col gap-2">
        {/* Zoom */}
        <div className="flex items-center gap-2">
          <span className={DEV_LABEL}>Zoom</span>
          <button
            className={`w-6 h-6 text-body ${DEV_BTN}`}
            onClick={() => setDevZoom(Math.max(5, devZoom - 5))}
          >−</button>
          <span className="font-mono text-micro text-text-muted w-6 text-center">{devZoom}</span>
          <button
            className={`w-6 h-6 text-body ${DEV_BTN}`}
            onClick={() => setDevZoom(devZoom + 5)}
          >+</button>
        </div>

        {/* Zone lines toggle */}
        <div className="flex items-center gap-2">
          <span className={DEV_LABEL}>Lines</span>
          <button
            className={`px-2 h-6 font-mono text-micro tracking-wide uppercase ${DEV_BTN} ${showZoneLines ? '' : '!text-text-faint'}`}
            onClick={toggleZoneLines}
          >
            {showZoneLines ? 'On' : 'Off'}
          </button>
        </div>

        {/* Unlock */}
        <div className="flex items-center gap-2">
          <span className={DEV_LABEL}>Unlock</span>
          <button
            className={`px-2 h-6 font-mono text-micro tracking-wide uppercase ${DEV_BTN} hover:!text-signal hover:!border-signal/40 disabled:opacity-20 disabled:cursor-not-allowed`}
            onClick={() => nextConstellation && unlockConstellation(nextConstellation)}
            disabled={!nextConstellation}
          >
            {nextConstellation ?? 'All'}
          </button>
          <span className="font-mono text-micro text-text-muted">{unlockedConstellations.length}/{ALL_CONSTELLATIONS.length}</span>
          <button
            className={`px-2 h-6 font-mono text-micro tracking-wide uppercase ${DEV_BTN} hover:!text-ember hover:!border-ember/40 disabled:opacity-20 disabled:cursor-not-allowed`}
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
      <div className="absolute bottom-0 left-0 right-0 flex items-end justify-between p-3 tablet:p-6 desktop:p-12">
        {/* Controls hint */}
        <div className="font-mono text-micro tracking-spaced text-text-faint uppercase leading-relaxed">
          WASD · move · Shift · thrust · hold LMB / space · silk · RMB / R · recall · C · ask C.O-R.I
        </div>

        {/* Progress */}
        <div className="text-right">
          <span className="font-mono text-micro tracking-spaced text-text-faint uppercase">
            {scannedNodeIds.length} nodes scanned
          </span>
        </div>
      </div>

    </motion.div>
  );
}

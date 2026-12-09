"use client";

import { create } from "zustand";

/**
 * The Opening (Opening): the orb starts as the transmitter, big in the
 * middle, the moth in a cocoon at its centre, while the site gets ready.
 * Then space turns on and the orb docks bottom-right.
 *
 * transmitter → docked. `skyReady` is the sky's first frames drawn (the
 * moth is out of his cocoon from then on); `bumped`, the bumper has played
 * (its eye has opened on the orb: home/opening/Bumper); `settled`, the orb
 * has docked and come to rest: the moth and C.O.R beam in then (owner,
 * 2026-12-09: "spawn in after the orb is placed").
 */
interface OpeningState {
  phase: "transmitter" | "docked";
  skyReady: boolean;
  bumped: boolean;
  /** The bumper's eye is open on the orb: C.O.R's button and arc come in (owner, 2026-12-09). */
  orbOpen: boolean;
  settled: boolean;
  /** No WebGL here: the sky (and the game) can't run, so nothing waits for them (Codex's audit, 2026-12-09). */
  noSky: boolean;
  setNoSky: () => void;
  setSkyReady: () => void;
  setBumped: () => void;
  openOrb: () => void;
  settle: () => void;
  dock: () => void;
}

export const useOpening = create<OpeningState>((set) => ({
  phase: "transmitter",
  skyReady: false,
  bumped: false,
  orbOpen: false,
  settled: false,
  noSky: false,
  setNoSky: () => set({ noSky: true }),
  setSkyReady: () => set({ skyReady: true }),
  setBumped: () => set({ bumped: true }),
  openOrb: () => set({ orbOpen: true }),
  settle: () => set({ settled: true }),
  dock: () => set({ phase: "docked" }),
}));

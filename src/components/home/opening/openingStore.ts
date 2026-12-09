"use client";

import { create } from "zustand";

/**
 * The Opening (Opening): the orb starts as the transmitter, big in the
 * middle, the moth in a cocoon at its centre, while the site gets ready.
 * Then space turns on and the orb docks bottom-right.
 *
 * transmitter → docked. `skyReady` is the sky's first frames drawn (the
 * moth is out of his cocoon from then on); `bumped`, the bumper has played
 * (its eye has opened on the orb: home/opening/Bumper).
 */
interface OpeningState {
  phase: "transmitter" | "docked";
  skyReady: boolean;
  bumped: boolean;
  setSkyReady: () => void;
  setBumped: () => void;
  dock: () => void;
}

export const useOpening = create<OpeningState>((set) => ({
  phase: "transmitter",
  skyReady: false,
  bumped: false,
  setSkyReady: () => set({ skyReady: true }),
  setBumped: () => set({ bumped: true }),
  dock: () => set({ phase: "docked" }),
}));

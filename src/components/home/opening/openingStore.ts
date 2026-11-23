"use client";

import { create } from "zustand";

/**
 * The Opening (Opening): the orb starts as the transmitter, big in the
 * middle, the moth in a cocoon at its centre, while the site gets ready.
 * Then space turns on and the orb docks bottom-right.
 *
 * transmitter → docked. `skyReady` is the sky's first frames drawn (the
 * moth is out of his cocoon from then on).
 */
interface OpeningState {
  phase: "transmitter" | "docked";
  skyReady: boolean;
  setSkyReady: () => void;
  dock: () => void;
}

export const useOpening = create<OpeningState>((set) => ({
  phase: "transmitter",
  skyReady: false,
  setSkyReady: () => set({ skyReady: true }),
  dock: () => set({ phase: "docked" }),
}));

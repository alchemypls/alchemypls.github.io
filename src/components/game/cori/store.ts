import { create } from "zustand";
import type { ShownLine } from "./director";
import type { Vec2 } from "./types";

/** The line C.O-R.I is saying (changes rarely — React renders off this). */
export const useCoriStore = create<{ line: ShownLine | null; setLine: (l: ShownLine | null) => void }>((set) => ({
  line: null,
  setLine: (line) => set({ line }),
}));

/**
 * Where things are on screen, written by the game every frame and read by the
 * bubble's own animation loop (no React renders per frame).
 */
export const coriAnchor = {
  /** The butterfly, in CSS px from the top-left of the viewport. */
  x: 0,
  y: 0,
  /** Screen position of what the current line points at, if any. */
  point: null as Vec2 | null,
  /** Viewport size the positions are in. */
  w: 0,
  h: 0,
  /** False when the game isn't showing (homepage). */
  live: false,
};

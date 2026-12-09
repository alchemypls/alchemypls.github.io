import type { SectionConfig } from "./types";

export function getPlaySection(): SectionConfig {
  return {
    // Not shown: the screen-reader description of the game (Accessibility).
    // The new-story script (sheet: Content · Copy, 2026-12-08).
    panelContent:
      "A lesson over the real night sky, led by C.O.R: steer a luna moth, latch her butterfly onto stars and tie each constellation with silk; every star plays a note. " +
      "Keys: W A S D to move, Shift to thrust, hold Space for silk and let go to slingshot, R to recall, C to ask C.O.R, Escape to disengage.",
    deckContent: null,
    orbContent: { date: "Interactive Learning Prototype:" },
  };
}

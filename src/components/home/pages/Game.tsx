import type { SectionConfig } from "./types";

export function getPlaySection(): SectionConfig {
  return {
    // Not shown: the screen-reader description of the game (Accessibility).
    // Wording from the pitch and the controls hint; the owner may reword it.
    panelContent:
      "A game over the real night sky: steer a luna moth, latch the butterfly onto stars and tie them with silk for fireworks. " +
      "Keys: W A S D to move, Shift to thrust, hold Space for silk and let go to slingshot, R to recall, C to ask C.O-R.I, Escape to disengage.",
    deckContent: null,
    orbContent: { date: "SIMULATION" },
  };
}

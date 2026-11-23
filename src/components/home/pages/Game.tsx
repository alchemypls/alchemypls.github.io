import type { SectionConfig } from "./types";

export function getPlaySection(): SectionConfig {
  return {
    panelContent: null,
    deckContent: null,
    orbContent: { date: "SIMULATION" },
  };
}

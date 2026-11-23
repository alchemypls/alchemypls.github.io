import type { SectionConfig } from "./types";

export function getPlaySection(): SectionConfig {
  return {
    heading: "",
    panelContent: null,
    deckContent: null,
    orbContent: { title: "INITIATE", date: "SIMULATION" },
  };
}

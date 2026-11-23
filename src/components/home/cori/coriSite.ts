"use client";

import { create } from "zustand";
import type { SectionId } from "@/components/home/sections";

/**
 * Cori on the site (Story, Opening, Orb & Cori): her words and where she
 * goes, as data. Lines come from the owner: only the welcome is written
 * (Opening); every other line is empty until the owner gives it (Scope:
 * content). Empty lines: she still lands, but says nothing; tour stops with
 * an empty line are skipped in production and marked in development.
 */

/** The welcome, as decided (Opening). */
export const WELCOME =
  "Welcome. I'm C.O-R.I, Cosmic Operations – Research and Information, steward of this sector. Let me show you the lay of the stars.";

export interface TourStop {
  id: string;
  /** Go to this section first (the stop's target lives there). */
  section?: SectionId;
  /** Where she lands: the first visible match. */
  target: string;
  line: string;
}

const ENTRY = "#content [role=tab][aria-selected=true], #content [aria-expanded=true]";
const COMMS = "[data-cori-spot=résumé], [data-cori-spot=links]";

/** The tour (Opening): welcome → orb → comms → rail → one entry → Play (the mission). */
export const TOUR: TourStop[] = [
  { id: "welcome", target: "[data-cori-spot=orb]", line: WELCOME },
  { id: "orb", target: "[data-cori-spot=orb]", line: "" },
  { id: "comms", target: COMMS, line: "" },
  // The rail: on its current dot (on the line, not over the label)
  { id: "rail", target: "[data-cori-spot=rail]", line: "" },
  { id: "entry", section: "work", target: ENTRY, line: "" },
  { id: "mission", section: "play", target: "[data-cori-spot=launch]", line: "" },
];

/** Landing spots per section: what matters there (lines from the owner). */
export const SPOTS: Record<SectionId, { target: string; line: string; weight: number }[]> = {
  about: [{ target: COMMS, line: "", weight: 1 }],
  work: [{ target: ENTRY, line: "", weight: 1 }],
  skills: [{ target: "#content h1", line: "", weight: 1 }],
  projects: [{ target: ENTRY, line: "", weight: 1 }],
  osc: [{ target: ENTRY, line: "", weight: 1 }],
  play: [{ target: "[data-cori-spot=launch]", line: "", weight: 1 }],
};

/** In development, empty lines show as a marker so the flow can be seen. */
export const DEV = process.env.NODE_ENV === "development";
export const lineOrMarker = (id: string, line: string) => line || (DEV ? `[line needed: ${id}]` : "");

/** The tour stops that will run (production skips the empty ones). */
export const tourStops = () => TOUR.filter((s) => s.line || DEV);

const TOUR_KEY = "cori-tour";
export function tourDone(): boolean {
  try {
    return localStorage.getItem(TOUR_KEY) === "done";
  } catch {
    return false;
  }
}
export function markTourDone() {
  try {
    localStorage.setItem(TOUR_KEY, "done");
  } catch {
    /* private mode: she may tour again next time */
  }
}

/** The tour's state: which stop (or none); NEXT comes from her plate or the orb's button 1. */
interface CoriSiteState {
  stop: number | null;
  start: () => void;
  next: () => void;
  end: () => void;
}
export const useCoriSite = create<CoriSiteState>((set, get) => ({
  stop: null,
  start: () => set({ stop: 0 }),
  next: () => {
    const s = get().stop;
    if (s === null) return;
    if (s + 1 >= tourStops().length) get().end();
    else set({ stop: s + 1 });
  },
  end: () => {
    markTourDone();
    set({ stop: null });
  },
}));

"use client";

import { create } from "zustand";
import { useSurveyStore } from "@/store/surveyStore";
import type { SectionId } from "@/components/home/sections";

/**
 * Cori on the site (Story, Opening, Orb & Cori): her words and where she
 * goes, as data. Lines come from the owner: only the welcome is written
 * (Opening); every other line is empty until the owner gives it (Scope:
 * content). Empty lines: she still lands, but says nothing; tour stops with
 * an empty line are skipped in production and marked in development.
 */

/** The welcome (the new-story script, 2026-12-08: she's the guide, the visitor her student). */
export const WELCOME =
  "Welcome! I'm C.O-R.I, Celestial Operations – Research and Information, your guide to this sector of the night sky. Consider yourself enrolled! First, let me show you around.";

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

/**
 * The tour (Opening): welcome → orb → avatar → comms → rail → one entry →
 * Play (her first lesson). Lines: the sheet, Cori · Site (the new-story
 * script, 2026-12-08: the owner is her creator, the visitor her student).
 */
export const TOUR: TourStop[] = [
  { id: "welcome", target: "[data-cori-spot=orb]", line: WELCOME },
  // The orb stop is two beats (the orb, then her avatar): one plate each
  {
    id: "orb",
    target: "[data-cori-spot=orb]",
    line: "Here we have your O.R.B (Orbital Reconnaissance Bureau). It's your all-in-one comms device, HUD, scanner, and even a celestial simulator for our lessons. It's also my link to you, so I can project myself right here!",
  },
  {
    id: "avatar",
    target: "[data-cori-spot=orb]",
    line: "How do you like my avatar!? Ah, the fleeting beauty of life... is there anything so short, yet so vibrant with color, as Earth's butterflies!",
  },
  {
    id: "comms",
    target: COMMS,
    line: "And these are my creator's links! He built me, and the O.R.B, and he's very proud of us both. His GitHub and résumé are right here, if you want to see what else he's made.",
  },
  // The rail: on its current dot (on the line, not over the label)
  { id: "rail", target: "[data-cori-spot=rail]", line: "Ooo ooo, here's our navigation rail. If you're ever lost, look up (here). :D" },
  {
    id: "entry",
    section: "work",
    target: ENTRY,
    line: "My creator's projects and work! I've read every one... twice. I still don't understand half of them, but I'm very proud. Pick one and see!",
  },
  {
    id: "mission",
    section: "play",
    target: "[data-cori-spot=launch]",
    line: "Okay, that's my creator's side of things. Now for the fun part: your first lesson! The autumn sky is waiting, and I have so many stars to show you. Press the button? Class is in session. :D",
  },
];

/** Landing spots per section: what matters there (lines from the owner; sheet Cori · Site, Done 2026-12). */
/** `side`: she sits on its left edge, beside it (an entry: on its top edge she looked to be on the one above). */
export const SPOTS: Record<SectionId, { target: string; line: string; weight: number; side?: boolean }[]> = {
  about: [{ target: COMMS, line: "Oh, look at these buttons, they look so important... so... pressable....", weight: 1 }],
  work: [{ target: ENTRY, line: "My creator's work logs... lots of humans helping other humans. I think that's what jobs are?", weight: 1, side: true }],
  skills: [{ target: "#content h1", line: "Ooo, a skill tree! Well... a list. A skill list. List of earth skills.... Skills to pay earth bills?... Nailed it.", weight: 1 }],
  projects: [{ target: ENTRY, line: "These are the things my creator built! Pick one and I'll explain it as best I can. He says I'm getting better. :D", weight: 1, side: true }],
  osc: [{ target: ENTRY, line: "Open source... so they gave their code away? For free? Humans are so weird... I like it.", weight: 1, side: true }],
  play: [{ target: "[data-cori-spot=launch]", line: "Oh! Oh! That's the button! Lesson one starts right there... ready when you are!", weight: 1 }],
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

// Launching ends the tour: its last stop asks for exactly that, and a player who
// launches mid-tour has chosen to play (Replay tour in her menu brings it back).
useSurveyStore.subscribe((state, prev) => {
  if (state.isGameActive && !prev.isGameActive && useCoriSite.getState().stop !== null) useCoriSite.getState().end();
});

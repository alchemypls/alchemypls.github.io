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

/** The welcome, as decided (Opening). */
export const WELCOME =
  "Welcome. I'm C.O-R.I, Celestial Operations – Research and Information, steward of this sector. Let me show you the lay of the stars.";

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

/** The tour (Opening; lines: the owner's, 2026-11-25): welcome → orb → avatar → comms → rail → one entry → Play (the mission). */
export const TOUR: TourStop[] = [
  { id: "welcome", target: "[data-cori-spot=orb]", line: WELCOME },
  // The orb stop is two beats (the orb, then her avatar): one plate each
  {
    id: "orb",
    target: "[data-cori-spot=orb]",
    line: "Here we have your O.R.B (Orbital Reconnaissance Bureau). It's your all in one comms device, HUD, scanner, and even celestial recon simulation. It's also my link to you!",
  },
  {
    id: "avatar",
    target: "[data-cori-spot=orb]",
    line: "I can display my ORB interface with you! How do you like my Avatar!? Ah, the fleeting beauty of life, and is there nothing short yet so vibrant with color than earth's Butterflies!",
  },
  {
    id: "comms",
    target: COMMS,
    line: "Here we have the creator of this little device, I believe he is human, the data banks show rather little, but I did find some more of the important data links!",
  },
  // The rail: on its current dot (on the line, not over the label)
  { id: "rail", target: "[data-cori-spot=rail]", line: "Ooo ooo, here we have our navigation rail, so if you are ever lost, look up(here). :D" },
  {
    id: "entry",
    section: "work",
    target: ENTRY,
    line: "Ic, Ic.... I don't understand what any of this means but it seems the ORB's creator has had a few other projects and work build....I think they do.... things...",
  },
  {
    id: "mission",
    section: "play",
    target: "[data-cori-spot=launch]",
    line: "So I know I kinda just woke you up, and then bombarded you with text about some dude guy a few million light years away... but I kinda need help with something.... press the button? pls.... :*(",
  },
];

/** Landing spots per section: what matters there (lines from the owner; sheet Cori · Site, Done 2026-12). */
/** `side`: she sits on its left edge, beside it (an entry: on its top edge she looked to be on the one above). */
export const SPOTS: Record<SectionId, { target: string; line: string; weight: number; side?: boolean }[]> = {
  about: [{ target: COMMS, line: "Oh, look at these buttons, they look so important... so... pressable....", weight: 1 }],
  work: [{ target: ENTRY, line: "Hmm, the creator's work logs... lots of humans helping other humans. I think that's what jobs are?", weight: 1, side: true }],
  skills: [{ target: "#content h1", line: "Ooo, a skill tree! Well... a list. A skill list. List of earth skills.... Skills to pay earth bills?... Nailed it.", weight: 1 }],
  projects: [{ target: ENTRY, line: "These are the things the creator built! Pick one and I'll pretend I understand it. :D", weight: 1, side: true }],
  osc: [{ target: ENTRY, line: "Open source... so they gave their code away? For free? Humans are so weird... I like it.", weight: 1, side: true }],
  play: [{ target: "[data-cori-spot=launch]", line: "Oh! Oh! That's the button! The one I need help with... pls?", weight: 1 }],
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

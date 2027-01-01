"use client";

import { create } from "zustand";
import { loadJson, saveJson } from "@/components/game/io";
import { playCue } from "./sound";

/**
 * C.O.R's hold menu and the state it sets, shared by the site and the game.
 * The orb's C.O.R arc: a click is her action for where you are (the site:
 * she comes over; the game: disengage), a slide steps (the site: entries;
 * the game: Nearby), holding it opens this menu (OrbStick, CorMenu).
 *
 * Hush: she keeps quiet unless asked. On the site she still flies, but only
 * speaks on the tour or when called; in the game only lines of priority 3 and
 * up get through (answers when asked, milestones, the key tutorial lines).
 */

const HUSH_KEY = "cor-hushed";
/** In the game, the lowest line priority she still says when hushed. */
export const HUSHED_FLOOR = 3;

interface CorMenuState {
  open: boolean;
  setOpen: (open: boolean) => void;
  hushed: boolean;
  toggleHush: () => void;
  /** Counts the site taps of ?; SiteCor answers each one (flies to the spot, says its line). */
  summons: number;
  summon: () => void;
  /** The survey Index (game only): open over the sky, the game keeps running. */
  indexOpen: boolean;
  setIndexOpen: (open: boolean) => void;
  /** Nearby (game): when C.O.R last ringed what's around (performance.now() ms), or −∞. */
  nearbyAt: number;
  showNearby: () => void;
  /**
   * The slider on C.O.R's arc (game): which of the unlogged things in reach
   * she's pointing at, nearest first (0), wrapping; null until a slide. A
   * slide also brings Nearby's rings up (or keeps them up).
   */
  nearbyFocus: number | null;
  /** `quiet`: no sound (the slide already made its one). */
  stepNearby: (dir: 1 | -1, quiet?: boolean) => void;
  /** The Index is complete (game): her menu offers the finale. Set by SkyPlay. */
  finaleReady: boolean;
  setFinaleReady: (ready: boolean) => void;
  /** Counts the player's requests for the finale; SkyPlay starts it on each. */
  finaleAsks: number;
  askFinale: () => void;
  /** The game's first-flight tour is running (game): her menu offers to skip it. Set by C.O.R's watcher. */
  touring: boolean;
  setTouring: (touring: boolean) => void;
  /** Counts the player's skips of the tour; the watcher ends it on each. */
  tourSkips: number;
  skipTour: () => void;
}

/** Read the hush saved on an earlier visit (once the page has loaded: Home's effect). */
export function loadSavedHush() {
  useCorMenu.setState({ hushed: loadJson(HUSH_KEY) === true });
}

/** How long Nearby's rings stay up (ms). */
export const NEARBY_MS = 6000;

export const useCorMenu = create<CorMenuState>((set, get) => ({
  open: false,
  setOpen: (open) => set({ open }),
  // Off until the page has loaded (loadSavedHush), like the mute
  hushed: false,
  toggleHush: () => {
    const hushed = !get().hushed;
    saveJson(HUSH_KEY, hushed);
    set({ hushed });
  },
  summons: 0,
  summon: () => set((s) => ({ summons: s.summons + 1 })),
  indexOpen: false,
  setIndexOpen: (indexOpen) => {
    if (indexOpen !== get().indexOpen) playCue(indexOpen ? "index.open" : "index.close");
    set({ indexOpen });
  },
  nearbyAt: -Infinity,
  showNearby: () => {
    playCue("nearby");
    set({ nearbyAt: performance.now(), nearbyFocus: null });
  },
  nearbyFocus: null,
  stepNearby: (dir, quiet = false) => {
    const now = performance.now(), { nearbyAt, nearbyFocus } = get();
    const fresh = now - nearbyAt > NEARBY_MS || nearbyFocus === null;
    // One sound per slide (owner: "once, and one at a time"), Nearby's own
    if (!quiet) playCue("nearby");
    set({ nearbyAt: now, nearbyFocus: fresh ? (dir > 0 ? 0 : -1) : nearbyFocus + dir });
  },
  finaleReady: false,
  setFinaleReady: (finaleReady) => { if (finaleReady !== get().finaleReady) set({ finaleReady }); },
  finaleAsks: 0,
  askFinale: () => set((s) => ({ finaleAsks: s.finaleAsks + 1 })),
  touring: false,
  setTouring: (touring) => { if (touring !== get().touring) set({ touring }); },
  tourSkips: 0,
  skipTour: () => set((s) => ({ tourSkips: s.tourSkips + 1 })),
}));

export interface CorMenuItem {
  id: string;
  label: string;
  /** What it does, or why it's off (its tooltip and accessible description). */
  hint: string;
  /** Off items show (so the menu's shape stays put) but do nothing. */
  run?: () => void;
}

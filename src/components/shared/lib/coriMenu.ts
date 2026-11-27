"use client";

import { create } from "zustand";
import { loadJson, saveJson } from "@/components/game/io";
import { playCue } from "./sound";

/**
 * Cori's hold menu and the state it sets, shared by the site and the game.
 * The orb's ? button: a tap is Cori's action for where you are; holding it
 * opens this menu (OrbStick, CoriMenu).
 *
 * Hush: she keeps quiet unless asked. On the site she still flies, but only
 * speaks on the tour or when called; in the game only lines of priority 3 and
 * up get through (answers when asked, milestones, the key tutorial lines).
 */

const HUSH_KEY = "cori-hushed";
/** In the game, the lowest line priority she still says when hushed. */
export const HUSHED_FLOOR = 3;

interface CoriMenuState {
  open: boolean;
  setOpen: (open: boolean) => void;
  hushed: boolean;
  toggleHush: () => void;
  /** Counts the site taps of ?; SiteCori answers each one (flies to the spot, says its line). */
  summons: number;
  summon: () => void;
  /** The survey Index (game only): open over the sky, the game keeps running. */
  indexOpen: boolean;
  setIndexOpen: (open: boolean) => void;
  /** Nearby (game): when Cori last ringed what's around (performance.now() ms), or −∞. */
  nearbyAt: number;
  showNearby: () => void;
}

/** How long Nearby's rings stay up (ms). */
export const NEARBY_MS = 6000;

export const useCoriMenu = create<CoriMenuState>((set, get) => ({
  open: false,
  setOpen: (open) => set({ open }),
  hushed: loadJson(HUSH_KEY) === true,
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
    set({ nearbyAt: performance.now() });
  },
}));

export interface CoriMenuItem {
  id: string;
  label: string;
  /** What it does, or why it's off (its tooltip and accessible description). */
  hint: string;
  /** Off items show (so the menu's shape stays put) but do nothing. */
  run?: () => void;
}

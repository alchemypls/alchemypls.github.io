import { create } from "zustand";
import { loadJson, saveJson } from "@/components/game/io";

/**
 * The survey's logbook (Index, step 1; see the Index proposal doc): every
 * constellation charted, star scanned and sight seen, kept across visits.
 * Only the real sky goes in: no slingshots, no fireworks art (owner,
 * 2026-11-26). The Index screen reads it; C.O.R's watcher writes it.
 *
 * Dates are ISO days ("2026-11-26"); `null` = logged before the log existed
 * (seeded from C.O.R's memory, which kept stars and sights but not when).
 * `unread` holds the keys of entries not yet opened in the Index (for the
 * orb's unread dot, step 4): "c:<group>", "s:<gameId>", "o:<sightId>".
 * `noticed` holds the unread keys that were there when the Index was last
 * opened: the dot on C.O.R's ? shows only for unread entries newer than that.
 * `song` is every unlock in the order it happened (game/song: each plays
 * the next stretch of the étude): "p:<gameId>" a star's firework,
 * "c:<group>" a constellation charted, "o:<sightId>" a sight scanned.
 * `finaleAt` = the day C.O.R's finale (offered once the Index is complete) first played to its end.
 */

const LOG_KEY = "star-survey-log";
const VERSION = 1;

export interface ChartedEntry {
  /** Day first charted. */
  at: string | null;
  /** Times charted (it can be tied again in a later visit). */
  times: number;
  /** Your silk's figure when the chain fired: world units, thinned and rounded. */
  figure: [number, number][];
}

export interface FoundEntry {
  at: string | null;
}

export interface SightEntry extends FoundEntry {
  /** Visits so far (each unlocks one more of C.O.R's facts). */
  visits: number;
}

export interface SurveyLog {
  version: number;
  constellations: Record<string, ChartedEntry>;
  stars: Record<string, FoundEntry>;
  sights: Record<string, SightEntry>;
  unread: string[];
  noticed: string[];
  song: string[];
  finaleAt: string | null;
}

interface SurveyLogState extends SurveyLog {
  /** A constellation's chain fired; `figure` = the silk's path (world units). */
  chart: (group: string, figure: readonly { x: number; y: number }[]) => void;
  scanStar: (gameId: string | number) => void;
  /** A sight C.O.R remarked on; `visits` = its visit count now. */
  seeSight: (id: string, visits: number) => void;
  /** Opened in the Index: no longer unread. */
  markRead: (key: string) => void;
  /** The Index was opened: everything unread now has been noticed (the dot clears). */
  notice: () => void;
  /** Carry over what C.O.R already remembered (stars scanned, sights visited) without dates. */
  seed: (stars: (string | number)[], sights: Record<string, number>) => void;
  /** Add an unlock to the song; its place in it, or null if it was already there. */
  addToSong: (key: string) => number | null;
  /** Unlocks from before the song existed, in a likely order (no sound). */
  seedSong: (keys: string[]) => void;
  setFinale: () => void;
  reset: () => void;
}

const today = () => new Date().toISOString().slice(0, 10);

const empty = (): SurveyLog => ({
  version: VERSION, constellations: {}, stars: {}, sights: {}, unread: [], noticed: [], song: [], finaleAt: null,
});

function load(): SurveyLog {
  const raw = loadJson(LOG_KEY) as Partial<SurveyLog> | null;
  if (!raw || typeof raw !== "object") return empty();
  return {
    version: VERSION,
    constellations: raw.constellations ?? {},
    stars: raw.stars ?? {},
    sights: raw.sights ?? {},
    unread: raw.unread ?? [],
    noticed: raw.noticed ?? [],
    song: raw.song ?? [],
    finaleAt: raw.finaleAt ?? null,
  };
}

const pick = (s: SurveyLog): SurveyLog => ({
  version: VERSION, constellations: s.constellations, stars: s.stars, sights: s.sights, unread: s.unread, noticed: s.noticed,
  song: s.song, finaleAt: s.finaleAt,
});

/** Is there anything unread the player hasn't seen the Index since? (the dot on C.O.R's ?) */
export const hasNewEntries = (s: SurveyLog) => s.unread.some((k) => !s.noticed.includes(k));

/** Minimum gap (world units) between kept figure points; arcs round stars come in very fine. */
const FIGURE_STEP = 0.5;

/** Thin a silk path to points at least FIGURE_STEP apart (always keeping the ends), rounded to 0.1. */
export function thinFigure(path: readonly { x: number; y: number }[]): [number, number][] {
  const out: [number, number][] = [];
  const r = (v: number) => Math.round(v * 10) / 10;
  let lx = Infinity, ly = Infinity;
  path.forEach((p, i) => {
    if (i === path.length - 1 || Math.hypot(p.x - lx, p.y - ly) >= FIGURE_STEP) {
      out.push([r(p.x), r(p.y)]);
      lx = p.x; ly = p.y;
    }
  });
  return out;
}

export const useSurveyLog = create<SurveyLogState>((set, get) => {
  /** Apply a change and save the whole log. */
  const commit = (next: Partial<SurveyLog>) => {
    set(next);
    saveJson(LOG_KEY, pick(get()));
  };
  const unreadWith = (key: string) => (get().unread.includes(key) ? get().unread : [...get().unread, key]);

  return {
    ...load(),

    chart: (group, figure) => {
      const prev = get().constellations[group];
      commit({
        constellations: {
          ...get().constellations,
          // Keep the first figure and date; count the re-ties
          [group]: prev ? { ...prev, times: prev.times + 1 } : { at: today(), times: 1, figure: thinFigure(figure) },
        },
        unread: prev ? get().unread : unreadWith(`c:${group}`),
      });
    },

    scanStar: (gameId) => {
      const id = String(gameId);
      if (get().stars[id]) return;
      commit({ stars: { ...get().stars, [id]: { at: today() } }, unread: unreadWith(`s:${id}`) });
    },

    seeSight: (id, visits) => {
      const prev = get().sights[id];
      if (prev && prev.visits >= visits) return;
      commit({
        sights: { ...get().sights, [id]: { at: prev ? prev.at : today(), visits } },
        unread: prev ? get().unread : unreadWith(`o:${id}`),
      });
    },

    markRead: (key) => {
      if (!get().unread.includes(key)) return;
      commit({ unread: get().unread.filter((k) => k !== key), noticed: get().noticed.filter((k) => k !== key) });
    },

    notice: () => {
      if (!hasNewEntries(get())) return;
      commit({ noticed: [...get().unread] });
    },

    seed: (stars, sights) => {
      const s = { ...get().stars }, o = { ...get().sights };
      let changed = false;
      for (const id of stars.map(String)) if (!s[id]) { s[id] = { at: null }; changed = true; }
      for (const [id, visits] of Object.entries(sights)) {
        if (!o[id] || o[id].visits < visits) { o[id] = { at: o[id] ? o[id].at : null, visits }; changed = true; }
      }
      if (changed) commit({ stars: s, sights: o });
    },

    addToSong: (key) => {
      if (get().song.includes(key)) return null;
      commit({ song: [...get().song, key] });
      return get().song.length - 1;
    },

    seedSong: (keys) => {
      const have = new Set(get().song);
      const add = keys.filter((k) => !have.has(k));
      if (add.length) commit({ song: [...get().song, ...add] });
    },

    setFinale: () => commit({ finaleAt: today() }),

    reset: () => commit(empty()),
  };
});

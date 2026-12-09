/**
 * C.O.R — Celestial Operations Research.
 *
 * The player's buddy, riding on the butterfly: points things out, gives
 * directions, guides the first steps, shares what's known about the sky, and
 * makes light small talk.
 *
 * Three parts, kept apart so any one can be swapped:
 * - the watcher (`watch.ts`) turns what happens in the game into `CorEvent`s;
 * - a provider (`CorProvider`) decides what C.O.R says about an event —
 *   scripted today (`scripted.ts`), an LLM later, same interface;
 * - the director (`director.ts`) decides *when*: priorities, cooldowns, a
 *   short queue, so lines never pile up or talk over each other.
 * The speech bubble (`CorBubble.tsx`) just shows the director's current line.
 */

import type { StarInfo } from "./starInfo";

export interface Vec2 {
  x: number;
  y: number;
}

/** A star, as C.O.R talks about it. */
export interface StarRef {
  /** Index in the sim's star list. */
  index: number;
  /** The game's star id (HYG) — key into star_info.json and the survey store. */
  gameId: string | number;
  /** Proper name (e.g. "Mirach"), if it has one. */
  name?: string;
  /** IAU abbreviation, e.g. "And". */
  constellation: string;
  /** Display name, e.g. "Andromeda". */
  constellationName: string;
}

/** Something in the sky worth remarking on — a nebula, galaxy or cluster. */
export interface Sight {
  id: string;
  name: string;
  /** Sim-world position. */
  at: Vec2;
  /** Rough radius of its bright body (sim units): how close counts as "at" it. */
  r: number;
}

/** What happened, in C.O.R's terms. */
export type CorEvent =
  /** The player launched into the game. `returning`: they've played before. */
  | { type: "session_start"; returning: boolean }
  /** A star just came within reach of the silk. */
  | { type: "near_star"; star: StarRef }
  /** The butterfly landed on a star — a constellation tie has begun (or, on a finished star, a slingshot). */
  | { type: "latched"; star: StarRef; finished: boolean }
  /**
   * Back on a star that's been tied: C.O.R scans it and reads out what it
   * is. `first`: never inspected before (any session).
   */
  | { type: "inspect"; star: StarRef; info: StarInfo; first: boolean }
  /** She didn't reach the star in time. */
  | { type: "missed"; star?: StarRef }
  /** The silk was dropped / recalled mid-tie. */
  | { type: "dropped" }
  /** A knot tied round a star. `tied` of `total` in its constellation. */
  | { type: "knot"; star: StarRef; tied: number; total: number }
  /** Every star of a constellation tied: the chain just fired (the butterfly sets it off). */
  | { type: "chain_fired"; constellation: string; name: string }
  /** A constellation's fireworks have finished and its figure shows — it's charted. */
  | { type: "constellation_complete"; constellation: string; name: string; done: number; total: number }
  /** The last constellation. */
  | { type: "all_complete" }
  /** The Index is complete: she offers the finale (the player accepts from her menu or the ? tap). */
  | { type: "finale_offer" }
  /** The finale is starting: she leads the way, then they jump to its start. */
  | { type: "finale_lead" }
  /** Flung off a finished star. */
  | { type: "slingshot" }
  /** The moth slammed into a star (no damage in this game: she laughs). `speed` = how hard, into it. */
  | { type: "slam"; star?: StarRef; speed: number }
  /** No input for a while. */
  | { type: "idle"; seconds: number }
  /** The player asked (C key). */
  | { type: "ask" }
  /** A nebula / galaxy / cluster came into view. `visits`: times seen before (all sessions). */
  | { type: "sight"; sight: Sight; visits: number }
  /** A quiet stretch of free flight — room for small talk. */
  | { type: "chatter" };

export type CorEventType = CorEvent["type"];

/** Where the next unfinished constellation is, from the moth. */
export interface Heading {
  constellation: string;
  name: string;
  /** Its nearest star (sim world). */
  at: Vec2;
  /** Distance in sim units. */
  distance: number;
  /** "up", "down-left", … in screen terms. */
  direction: string;
}

/**
 * A snapshot of the game for the provider. Everything an LLM would need to
 * write a fitting line, in plain values (serialisable as-is into a prompt).
 */
export interface CorContext {
  /** Seconds since the session started. */
  time: number;
  /** Constellations finished / in the sky. */
  done: string[];
  total: number;
  /** Constellation being tied right now, if any. */
  tying: {
    constellation: string; name: string; tied: number; total: number;
    /** Nearest star of it still to tie, from the moth. */
    next: { name?: string; at: Vec2; direction: string; /** It's the star she's anchored on — loop back round it. */ home?: boolean } | null;
    /** The chain is firing right now. */
    firing: boolean;
  } | null;
  /** Latched on a finished star (a slingshot, not a tie), and its constellation. */
  slinging: { constellation: string; name: string; star: StarRef; info: StarInfo | null } | null;
  /** Nearest unfinished constellation. */
  next: Heading | null;
  /** Sessions played before this one. */
  sessions: number;
  /** Ids of the last few lines said (avoid repeats; conversational memory for an LLM). */
  recent: string[];
}

export type CorMood = "neutral" | "happy" | "curious" | "alert";

/** Something C.O.R says. */
export interface CorLine {
  /** Stable id of the line (or line + variant), for repeat avoidance and memory. */
  id: string;
  text: string;
  /**
   * 0 small talk · 1 remarks · 2 guidance · 3 tutorial / milestones · 4 the moment itself (a chain firing).
   * A higher-priority line can cut in on a lower one; equal waits its turn.
   */
  priority: number;
  /** Point at this (sim world) while the line shows — an arrow if it's off screen. */
  point?: Vec2;
  /** Seconds to keep it up after it's fully typed (default: by length). */
  hold?: number;
  mood?: CorMood;
  /** Who says it: C.O.R (default), or now and then C.A.L.E.B, the moth (the finale's exchanges). */
  who?: "moth";
}

/** A provider's answer: nothing, a line, or a few lines said in order. */
export type CorAnswer = CorLine | CorLine[] | null;

/** Writes C.O.R's lines. Scripted now; an LLM can implement the same thing (and may answer async). */
export interface CorProvider {
  respond(event: CorEvent, ctx: CorContext): CorAnswer | Promise<CorAnswer>;
}

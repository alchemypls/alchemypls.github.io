/**
 * First flight: the game's opening tour (owner, 2026-12-04). Light, and it
 * takes its time: one thing to do per step, C.O.R says one line pointing at
 * it (her pointer only, no marker), then goes quiet and waits, with no
 * timer. Once it's done, a few seconds' pause before the next step, so what
 * just happened can land. Her small talk and idle nudges stay off until the
 * tour ends. Skippable from her menu; remembered across visits (a player
 * who leaves halfway picks up at the step they reached).
 *
 * Order (owner): arrive → fly → approach → latch → tie → chart → scan →
 * slingshot → the Index and asking.
 *
 * Lines: the sheet, C.O.R · Game, "First flight" (the new-story script,
 * 2026-12-08: the tour is her first lesson). A line left "" would be
 * Needed: development shows a marker; production says nothing.
 */

import type { World } from "../sim/world";
import { TUTORIAL } from "./scripted";
import type { Sky } from "../sim/sky";
import { useSurveyLog } from "@/store/surveyLog";
import type { CorEvent, CorLine, Sight, Vec2 } from "./types";

/** What the tour knows about play, each frame. */
export interface FlightView {
  /** Things the player has done (any time this session, or before). */
  did: Set<"latched" | "knot" | "firing" | "charted" | "scanned" | "slung">;
  /** Distance flown since this step's line (sim units). */
  moved: number;
  /** An unfinished star is in reach right now. */
  inReach: boolean;
  /** Seconds since this step's line was said. */
  since: number;
}

type Target = "next" | "sight" | "charted";

export interface FlightStep {
  id: string;
  /** Said as the step starts, pointing at `point`. */
  line: string;
  /** Said once it's done (before the pause). */
  after?: string;
  point?: Target;
  /** Done already when the step comes up: its line is skipped (the `after` still waits on `done`). */
  skip?: (v: FlightView) => boolean;
  done: (v: FlightView) => boolean;
  /** Pause after it's done, and she's finished talking, before the next step (s). */
  pause: number;
  /** Optional steps move on after this long (s). */
  timeout?: number;
}

/** Hello waits this long into play: the beam has built the moth. */
export const ARRIVE_AT = 1.6;
/** No progress on a step this long (s): she says its line once more. */
const REMIND_AFTER = 35;

export const FIRST_FLIGHT: FlightStep[] = [
  {
    id: "arrive",
    line: TUTORIAL.hello,
    done: () => true,
    pause: 4,
  },
  {
    id: "fly",
    line: TUTORIAL.controls,
    done: (v) => v.moved > 30,
    pause: 2.5,
  },
  {
    id: "approach",
    line: "Here, fly us towards one of these stars. Once you bring me in range, I can tie my silk to it!",
    point: "next",
    skip: (v) => v.did.has("latched"),
    done: (v) => v.inReach || v.did.has("latched"),
    pause: 0.5,
  },
  {
    id: "latch",
    line: TUTORIAL.near,
    point: "next",
    skip: (v) => v.did.has("latched"),
    done: (v) => v.did.has("latched"),
    pause: 1.5,
  },
  {
    id: "tie",
    line: TUTORIAL.latched,
    point: "next",
    skip: (v) => v.did.has("knot"),
    done: (v) => v.did.has("knot"),
    pause: 2,
  },
  {
    id: "chart",
    line: TUTORIAL.knot,
    point: "next",
    skip: (v) => v.did.has("firing") || v.did.has("charted"),
    done: (v) => v.did.has("charted"),
    // After the fireworks: every firework plays a note of the song
    after: "Your first constellation! Every star you tie plays a note. Learn the whole autumn sky and you'll have played the whole song.",
    pause: 4,
  },
  {
    id: "scan",
    line: "Ooo, see that? Not everything out here is a star. Fly us in close... hear the notes speed up? Stay near it and I'll scan it for our notes.",
    point: "sight",
    skip: (v) => v.did.has("scanned"),
    done: (v) => v.did.has("scanned"),
    pause: 4,
  },
  {
    id: "sling",
    line: TUTORIAL.sling,
    point: "charted",
    skip: (v) => v.did.has("slung"),
    done: (v) => v.did.has("slung"),
    timeout: 30,
    pause: 3,
  },
  {
    id: "index",
    line: TUTORIAL.ask,
    // The sky's yours: the tour's last word
    after: "And that's lesson one! The rest of the autumn sky is yours to explore. Everything we learn goes in the Index (hold the butterfly icon to find it). I'll be right here.",
    done: () => true,
    pause: 0,
  },
];

/** The one-time tutorial lines the tour stands in for (marked said, so they don't double it). */
export const TOUR_REPLACES = ["tut:hello", "tut:controls", "tut:near", "tut:latched", "tut:knot", "tut:complete", "tut:ask", "tut:sling"];

export interface Flight {
  /** Step index (FIRST_FLIGHT.length = finished). */
  step: number;
  /** C.O.R's clock when this step's line was said, null until it is. */
  saidAt: number | null;
  /** When it was done (its pause runs from here), null until it is. */
  doneAt: number | null;
  reminded: boolean;
  /** Since when she's been quiet, once the step is done (the pause), null while she talks. */
  quietAt: number | null;
  moved: number;
  did: FlightView["did"];
  last: Vec2 | null;
}

export function createFlight(step: number): Flight {
  return { step, saidAt: null, doneAt: null, reminded: false, quietAt: null, moved: 0, did: new Set(), last: null };
}

/** Note what the player did, from this frame's events. */
export function flightSaw(f: Flight, events: CorEvent[]) {
  for (const e of events) {
    if (e.type === "latched" && !e.finished) f.did.add("latched");
    else if (e.type === "knot") f.did.add("knot");
    else if (e.type === "chain_fired") f.did.add("firing");
    else if (e.type === "constellation_complete") f.did.add("charted");
    else if (e.type === "sight") f.did.add("scanned");
    else if (e.type === "slingshot") f.did.add("slung");
  }
}

/** What the player's done before this session (a returning player skips those steps). */
export function flightBefore(f: Flight, charted: number) {
  if (charted > 0) for (const d of ["latched", "knot", "firing", "charted"] as const) f.did.add(d);
  if (Object.keys(useSurveyLog.getState().sights).length) f.did.add("scanned");
}

function target(kind: Target | undefined, w: World, sky: Sky, sights: Sight[], next: Vec2 | undefined): Vec2 | undefined {
  const m = w.flight.moth;
  const d = (p: Vec2) => Math.hypot(p.x - m.x, p.y - m.y);
  if (kind === "next") return next;
  if (kind === "sight") {
    const logged = useSurveyLog.getState().sights;
    let best: Sight | undefined;
    for (const s of sights) if (!logged[s.id] && (!best || d(s.at) < d(best.at))) best = s;
    return best?.at;
  }
  if (kind === "charted") {
    let best: Vec2 | undefined;
    for (const i of w.silk.finished) {
      const s = sky.stars[i];
      if (s && (!best || d(s) < d(best))) best = { x: s.x, y: s.y };
    }
    return best;
  }
  return undefined;
}

const needed = (id: string): string | null =>
  process.env.NODE_ENV === "development" ? `[line needed: first flight · ${id}]` : null;

/**
 * Step the tour. Returns the lines to say this frame (priority 3, they go
 * past a hush) and whether it just finished. `fill` puts the constellation's
 * name in; `quiet`: she isn't talking and has nothing queued.
 */
export function stepFlight(
  f: Flight, now: number, w: World, sky: Sky,
  o: { sights: Sight[]; next: Vec2 | undefined; inReach: boolean; quiet: boolean; fill: (t: string) => string },
): { lines: CorLine[]; finished: boolean } {
  const lines: CorLine[] = [];
  const step = FIRST_FLIGHT[f.step];
  if (!step) return { lines, finished: false };
  const m = w.flight.moth;
  if (f.last && f.saidAt !== null) f.moved += Math.hypot(m.x - f.last.x, m.y - f.last.y);
  f.last = { x: m.x, y: m.y };
  const view: FlightView = { did: f.did, moved: f.moved, inReach: o.inReach, since: f.saidAt === null ? 0 : now - f.saidAt };
  const say = (id: string, text: string, point?: Vec2) => {
    const t = text ? o.fill(text) : needed(id);
    if (t) lines.push({ id: `flight:${id}`, text: t, priority: 3, point, hold: 4.5, mood: id === "arrive" ? "happy" : "curious" });
  };

  // Its line: when she's quiet (the step's turn has come)
  if (f.saidAt === null) {
    if (f.step === 0 && now < ARRIVE_AT) return { lines, finished: false };
    if (!o.quiet) return { lines, finished: false };
    f.saidAt = now;
    f.moved = 0;
    if (!step.skip?.(view)) say(step.id, step.line, target(step.point, w, sky, o.sights, o.next));
    return { lines, finished: false };
  }

  if (f.doneAt === null) {
    const timedOut = step.timeout !== undefined && view.since >= step.timeout;
    if (step.done(view) || timedOut) {
      f.doneAt = now;
      if (step.after !== undefined) say(`${step.id}:after`, step.after);
    } else if (!f.reminded && view.since >= REMIND_AFTER && o.quiet) {
      // Still waiting: once more, pointing again (it may have moved)
      f.reminded = true;
      if (step.line) say(`${step.id}:again`, step.line, target(step.point, w, sky, o.sights, o.next));
    }
    return { lines, finished: false };
  }

  // Done: once she's said her piece, the pause, then the next step
  if (!o.quiet) { f.quietAt = null; return { lines, finished: false }; }
  f.quietAt ??= now;
  if (now - f.quietAt < step.pause) return { lines, finished: false };
  f.step++;
  f.saidAt = null;
  f.doneAt = null;
  f.quietAt = null;
  f.reminded = false;
  return { lines, finished: f.step >= FIRST_FLIGHT.length };
}

/**
 * Watches the game and tells C.O-R.I what happened.
 *
 * Fed each frame from SkyPlay with the world's notes (silk events) and state;
 * turns them into `CoriEvent`s, adds the ones it notices itself (a star coming
 * in reach, the player idling, a nebula drifting into view, quiet stretches),
 * builds the context snapshot, and steps the director. Publishes the current
 * line to the store and the bubble's screen anchor every frame.
 */

import { World, WorldNote } from "../sim/world";
import { CONSTELLATION_NAMES, Sky } from "../sim/sky";
import { finishedStars, revealTime } from "../sim/run";
import { nearestStar } from "../silk/silkRope";
import { View } from "../render/skyRender";
import { HUSHED_FLOOR, useCoriMenu } from "@/components/shared/lib/coriMenu";
import { Director, createDirector, hush, quietFor, stepDirector, tell } from "./director";
import { CoriMemory, createScriptedCori, loadMemory, saveMemory } from "./scripted";
import { coriAnchor, useCoriStore } from "./store";
import { StarInfoTable, loadStarInfo } from "./starInfo";
import { useSurveyStore } from "@/store/surveyStore";
import { useSurveyLog } from "@/store/surveyLog";
import { CoriContext, CoriEvent, CoriProvider, Heading, Sight, StarRef, Vec2 } from "./types";

/** No input for this long (s) → an idle nudge. */
const IDLE_AFTER = 18;
/** Free flight with C.O-R.I quiet this long (s) → small talk. */
const CHATTER_AFTER = 50;
/** A sight counts as "in view" within this fraction of the screen's half-height of the centre. */
const SIGHT_RADIUS = 0.75;
/** Longest wait for a constellation's fireworks before calling it charted anyway (s). */
const CHART_MAX = 30;
/** How often to look for sights (s). */
const SIGHT_EVERY = 0.5;
/** Only point out a sight after C.O-R.I has been quiet this long (s) — one at a time, never over guidance. */
const SIGHT_QUIET = 2.5;

export interface CoriWatch {
  director: Director;
  provider: CoriProvider;
  memory: CoriMemory;
  /** Game clock (s) — the director's time base. */
  time: number;
  started: boolean;
  idleFor: number;
  sightClock: number;
  /** Sights already remarked on this session. */
  seen: Set<string>;
  /** Constellations finished (by group key). */
  done: Set<string>;
  wasScannable: boolean;
  shownKey: number;
  /** Set by `ask()` (C key), consumed next step. */
  asked: boolean;
  /** Constellations whose chain fired, waiting for their fireworks to finish (game time fired). */
  charting: Map<string, number>;
  /** Star info (loaded in the background; null until then). */
  info: StarInfoTable | null;
  /** Stars inspected this session. */
  inspected: Set<string>;
}

export function createCoriWatch(provider?: CoriProvider): CoriWatch {
  const memory = loadMemory();
  const c: CoriWatch = {
    director: createDirector(),
    provider: provider ?? createScriptedCori(memory),
    memory,
    time: 0,
    started: false,
    idleFor: 0,
    sightClock: 0,
    seen: new Set(),
    done: new Set(),
    wasScannable: false,
    shownKey: 0,
    asked: false,
    charting: new Map(),
    info: null,
    inspected: new Set(),
  };
  loadStarInfo().then((t) => { c.info = t; }).catch((err) => console.warn("C.O-R.I: no star info", err));
  // The star log carries over from earlier visits
  if (memory.stars.length) useSurveyStore.getState().addInspectedStars(memory.stars);
  // …and into the Index's log (undated: Cori kept what, not when)
  useSurveyLog.getState().seed(memory.stars, memory.sights);
  return c;
}

/** The player asked C.O-R.I for directions. */
export function askCori(c: CoriWatch) {
  c.asked = true;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function starRef(sky: Sky, i: number): StarRef | undefined {
  const s = sky.stars[i];
  if (!s) return undefined;
  return { index: i, gameId: s.gameId, name: s.name, constellation: s.group, constellationName: CONSTELLATION_NAMES[s.group] ?? s.group };
}

/** "up", "down and to the left", … from a vector in sim space (y up). */
export function direction(dx: number, dy: number): string {
  const a = Math.atan2(dy, dx) * 180 / Math.PI; // 0 = right, 90 = up
  const dirs = ["to the right", "up and to the right", "straight up", "up and to the left",
    "to the left", "down and to the left", "straight down", "down and to the right"];
  return dirs[(Math.round(a / 45) + 8) % 8];
}

/** Nearest unfinished constellation to the moth. */
function nextHeading(sky: Sky, from: Vec2, done: Set<string>): Heading | null {
  let best: Heading | null = null;
  for (const [group, idx] of sky.groups) {
    if (done.has(group)) continue;
    for (const i of idx) {
      const s = sky.stars[i];
      const d = Math.hypot(s.x - from.x, s.y - from.y);
      if (!best || d < best.distance) {
        best = {
          constellation: group, name: CONSTELLATION_NAMES[group] ?? group,
          at: { x: s.x, y: s.y }, distance: d, direction: direction(s.x - from.x, s.y - from.y),
        };
      }
    }
  }
  return best;
}

/**
 * Nearest star of `group` not yet knotted, from `from`. The star she's
 * anchored on is tied last (the silk loops back round it), so it only comes
 * up once it's the one left (`home`).
 */
function nextUntied(w: World, sky: Sky, group: string, from: Vec2) {
  const knotted = new Set(w.silk.knots.map((k) => k.star));
  const anchor = w.silk.targetStar;
  const untied = (sky.groups.get(group) ?? []).filter((i) => !knotted.has(i));
  const others = untied.filter((i) => i !== anchor);
  const home = others.length === 0 && untied.includes(anchor);
  let best: { name?: string; at: Vec2; direction: string; d: number } | null = null;
  for (const i of home ? [anchor] : others) {
    const s = sky.stars[i];
    const d = Math.hypot(s.x - from.x, s.y - from.y);
    if (!best || d < best.d) best = { name: s.name, at: { x: s.x, y: s.y }, direction: direction(s.x - from.x, s.y - from.y), d };
  }
  return best ? { name: best.name, at: best.at, direction: best.direction, home } : null;
}

/** She's latched on a star that's already finished — a slingshot. */
const onFinished = (w: World) => w.silk.phase === "anchored" && w.silk.finished.includes(w.silk.targetStar);

function context(c: CoriWatch, w: World, sky: Sky): CoriContext {
  const g = w.silk.group;
  const slingStar = onFinished(w) ? sky.stars[w.silk.targetStar] : undefined;
  const tying = g && !slingStar && (w.silk.phase === "anchored" || w.silk.phase === "firing")
    ? {
      constellation: g, name: CONSTELLATION_NAMES[g] ?? g,
      tied: w.silk.knots.filter((k) => sky.stars[k.star]?.group === g).length,
      total: sky.groups.get(g)?.length ?? 0,
      next: w.silk.phase === "anchored" ? nextUntied(w, sky, g, w.flight.moth) : null,
      firing: w.silk.phase === "firing",
    }
    : null;
  return {
    time: c.time,
    done: [...c.done],
    total: sky.groups.size,
    tying,
    slinging: slingStar
      ? {
        constellation: slingStar.group, name: CONSTELLATION_NAMES[slingStar.group] ?? slingStar.group,
        star: starRef(sky, w.silk.targetStar)!, info: c.info?.[String(slingStar.gameId)] ?? null,
      }
      : null,
    next: nextHeading(sky, w.flight.moth, c.done),
    sessions: c.memory.sessions,
    recent: [],
  };
}

// ─── Each frame ──────────────────────────────────────────────────────────────

/**
 * Step C.O-R.I. `notes`: the world's events since last frame; `inputActive`:
 * the player is steering / holding; `sights`: what's out there to remark on.
 */
export function stepCori(
  c: CoriWatch, w: World, sky: Sky, notes: WorldNote[], dt: number,
  opts: { playing: boolean; inputActive: boolean; view: View; sights: Sight[]; latchRange: number },
) {
  const { playing, view } = opts;
  coriAnchor.live = playing;
  if (!playing) {
    if (c.director.current || c.director.queue.length) hush(c.director, c.time);
    publish(c, w, view);
    return;
  }
  c.time += dt;

  const events: CoriEvent[] = [];
  let ctx: CoriContext | null = null;
  const ctxNow = () => (ctx ??= context(c, w, sky));

  if (!c.started) {
    c.started = true;
    // Constellations already finished in earlier visits
    const fin = new Set(finishedStars(w.run, w.stars));
    for (const [group, idx] of sky.groups) if (idx.every((i) => fin.has(i))) c.done.add(group);
    events.push({ type: "session_start", returning: c.memory.sessions > 0 });
    c.memory.sessions++;
    saveMemory(c.memory);
  }

  // The world's own events
  for (const n of notes) {
    if (typeof n === "string") {
      if (n.startsWith("SLINGSHOT")) events.push({ type: "slingshot" });
      continue;
    }
    switch (n.type) {
      case "land": {
        const star = starRef(sky, n.star);
        if (!star) break;
        const finished = w.silk.finished.includes(n.star);
        // Back on a tied star: inspect it (once a session — after that it's just a slingshot)
        const info = finished ? c.info?.[String(star.gameId)] : undefined;
        const key = String(star.gameId);
        if (info && !c.inspected.has(key)) {
          c.inspected.add(key);
          const first = !c.memory.stars.map(String).includes(key);
          if (first) { c.memory.stars.push(star.gameId); saveMemory(c.memory); }
          useSurveyStore.getState().addInspectedStars([star.gameId]);
          useSurveyLog.getState().scanStar(star.gameId);
          events.push({ type: "inspect", star, info, first });
        } else {
          events.push({ type: "latched", star, finished });
        }
        break;
      }
      case "slam":
        events.push({ type: "slam", star: starRef(sky, n.star), speed: n.speed });
        break;
      case "miss":
        events.push({ type: "missed", star: starRef(sky, n.star) });
        break;
      case "drop":
        events.push({ type: "dropped" });
        break;
      case "knot": {
        const star = starRef(sky, n.star);
        if (!star) break;
        const g = star.constellation;
        const tied = w.silk.knots.filter((k) => sky.stars[k.star]?.group === g).length;
        events.push({ type: "knot", star, tied, total: sky.groups.get(g)?.length ?? 0 });
        break;
      }
      case "complete": {
        // The chain fires now; it's "charted" once the fireworks are done (below)
        const g = n.group;
        // Into the log with your silk's figure (it's whole now, as the butterfly runs it)
        if (g) useSurveyLog.getState().chart(g, w.silk.frozen);
        if (!g || c.done.has(g)) break;
        c.done.add(g);
        c.charting.set(g, c.time);
        events.push({ type: "chain_fired", constellation: g, name: CONSTELLATION_NAMES[g] ?? g });
        break;
      }
    }
  }

  // Fireworks over (the red strings start to show): the constellation is charted
  for (const [g, since] of c.charting) {
    const at = revealTime(w.run, g);
    if ((at !== null && w.time >= at) || c.time - since > CHART_MAX) {
      c.charting.delete(g);
      events.push({
        type: "constellation_complete", constellation: g, name: CONSTELLATION_NAMES[g] ?? g,
        done: c.done.size - c.charting.size, total: sky.groups.size,
      });
      if (c.done.size === sky.groups.size && !c.charting.size) events.push({ type: "all_complete" });
    }
  }

  // A star coming into reach (free flight only)
  const near = w.silk.phase === "follow" ? nearestStar(w.silk, w.stars, w.flight.moth) : null;
  const scannable = !!near && near.star >= 0 && near.gap <= opts.latchRange;
  if (scannable && !c.wasScannable) {
    const star = starRef(sky, near!.star);
    if (star && !c.done.has(star.constellation)) events.push({ type: "near_star", star });
  }
  c.wasScannable = scannable;

  // Idle: no steering, not tying
  c.idleFor = opts.inputActive || w.silk.phase !== "follow" ? 0 : c.idleFor + dt;
  if (c.idleFor >= IDLE_AFTER) {
    events.push({ type: "idle", seconds: c.idleFor });
    c.idleFor = -IDLE_AFTER; // next nudge after twice as long
  }

  if (c.asked) {
    c.asked = false;
    events.push({ type: "ask" });
  }

  // Sights near the middle of the screen
  c.sightClock += dt;
  // (Not while the camera is pulled back for a finished constellation — everything's "in view" then)
  const zoomedOut = view.h / 2 / view.scale > 40;
  if (c.sightClock >= SIGHT_EVERY && !zoomedOut && quietFor(c.director, c.time) >= SIGHT_QUIET && !c.director.queue.length) {
    c.sightClock = 0;
    const r = (view.h / 2 / view.scale) * SIGHT_RADIUS;
    for (const s of opts.sights) {
      if (c.seen.has(s.id)) continue;
      if (Math.hypot(s.at.x - view.cx, s.at.y - view.cy) < r) {
        c.seen.add(s.id);
        const visits = c.memory.sights[s.id] ?? 0;
        events.push({ type: "sight", sight: s, visits });
        useSurveyLog.getState().seeSight(s.id, visits + 1);
        break; // one at a time
      }
    }
  }

  // Small talk in a long quiet stretch of free flight
  if (!events.length && w.silk.phase === "follow" && quietFor(c.director, c.time) > CHATTER_AFTER) {
    events.push({ type: "chatter" });
  }

  const clock = () => c.time;
  const floor = useCoriMenu.getState().hushed ? HUSHED_FLOOR : 0;
  for (const e of events) tell(c.director, c.provider, e, ctxNow(), c.time, clock, floor);
  // A line that got no answer still shouldn't trigger chatter straight away
  if (events.some((e) => e.type === "chatter")) c.director.quietSince = c.time;

  stepDirector(c.director, c.time);
  publish(c, w, view);
}

/** Current line → store (when it changes); butterfly + pointer → screen anchor. */
function publish(c: CoriWatch, w: World, v: View) {
  const line = c.director.current;
  const key = line?.key ?? 0;
  if (key !== c.shownKey) {
    c.shownKey = key;
    useCoriStore.getState().setLine(line);
  }
  const X = (x: number) => (x - v.cx) * v.scale + v.w / 2;
  const Y = (y: number) => v.h / 2 - (y - v.cy) * v.scale;
  coriAnchor.x = X(w.silk.butterfly.x);
  coriAnchor.y = Y(w.silk.butterfly.y);
  coriAnchor.w = v.w;
  coriAnchor.h = v.h;
  coriAnchor.point = line?.point ? { x: X(line.point.x), y: Y(line.point.y) } : null;
}

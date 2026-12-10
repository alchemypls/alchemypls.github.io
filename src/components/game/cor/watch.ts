/**
 * Watches the game and tells C.O.R what happened.
 *
 * Fed each frame from SkyPlay with the world's notes (silk events) and state;
 * turns them into `CorEvent`s, adds the ones it notices itself (a star coming
 * in reach, the player idling, a nebula drifting into view, quiet stretches),
 * builds the context snapshot, and steps the director. Publishes the current
 * line to the store and the bubble's screen anchor every frame.
 */

import { World, WorldNote } from "../sim/world";
import { CONSTELLATION_NAMES, Sky } from "../sim/sky";
import { finishedStars, revealTime } from "../sim/run";
import { nearestStar } from "../silk/silkRope";
import { View } from "../render/skyRender";
import { HUSHED_FLOOR, useCorMenu } from "@/components/shared/lib/corMenu";
import { Director, createDirector, hush, quietFor, say, stepDirector, tell } from "./director";
import { FIRST_FLIGHT, Flight, TOUR_REPLACES, createFlight, flightBefore, flightSaw, stepFlight } from "./firstFlight";
import { CorMemory, FINALE_TALK, createScriptedCor, loadMemory, saveMemory } from "./scripted";
import { corAnchor, useCorStore } from "./store";
import { StarInfoTable, loadStarInfo } from "./starInfo";
import { useSurveyStore } from "@/store/surveyStore";
import { useSurveyLog } from "@/store/surveyLog";
import { playCue } from "@/components/shared/lib/sound";
import { songUnlock } from "../song/song";
import { CorContext, CorEvent, CorProvider, Heading, Sight, StarRef, Vec2 } from "./types";

/** No input for this long (s) → an idle nudge. */
const IDLE_AFTER = 18;
/** Free flight with C.O.R quiet this long (s) → small talk. */
const CHATTER_AFTER = 50;
/** Longest wait for a constellation's fireworks before calling it charted anyway (s). */
const CHART_MAX = 30;
/** How often to look for sights (s). */
const SIGHT_EVERY = 0.5;
/** A logged sight's next fact (a revisit) waits until C.O.R has been quiet this long (s). */
const SIGHT_QUIET = 2.5;

// ─── Scanning (Index step 2) ─────────────────────────────────────────────────
/** How long C.O.R takes to scan something in range (s). */
export const SCAN_TIME = 1.5;
/** Pings start this far (sim units) past a target's scan range. */
export const PING_RANGE = 30;
/** Scan range: within this of a star's surface; within the sight's body (at least SIGHT_REACH_MIN, at most SIGHT_REACH_MAX). */
const STAR_REACH = 3;
const SIGHT_REACH_MIN = 5;
const SIGHT_REACH_MAX = 18;

/**
 * Something not yet in the survey log that C.O.R can scan: a sight (its
 * nebula or galaxy shows dim until then) or a star of a charted
 * constellation she hasn't read out yet.
 */
export interface ScanTarget {
  kind: "sight" | "star";
  /** Sight id or star index. */
  key: string;
  name: string;
  at: Vec2;
  /** Scan range from `at` (sim units). */
  reach: number;
}

/** What the scanner's doing (drawn by `drawScan`). */
export interface ScanState {
  /** Nearest unlogged target within ping range, or null. */
  target: ScanTarget | null;
  /** 0 = out of range or outside scan reach; 1 = right at the edge of scan reach (for the ping's pace). */
  near: number;
  /** Scan progress 0–1 (only while in range in free flight). */
  progress: number;
  /** Last thing logged, and when (C.O.R's clock), for the flash. */
  logged: { at: Vec2; reach: number; time: number; kind: "star" | "sight" } | null;
  /** "LOGGED · Mirach" stamps rising off the moth (C.O.R's clock when logged). */
  stamps: { text: string; time: number }[];
}

/** How long a LOGGED stamp shows (s). */
export const STAMP_TIME = 1.8;

function stamp(c: CorWatch, name: string) {
  c.scan.stamps = c.scan.stamps.filter((s) => c.time - s.time < STAMP_TIME);
  c.scan.stamps.push({ text: `LOGGED · ${name}`, time: c.time });
}

export interface CorWatch {
  director: Director;
  provider: CorProvider;
  memory: CorMemory;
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
  /** Set by `offerFinale()`, consumed next step. */
  offering: boolean;
  /** Set by `leadFinale()`, consumed next step. */
  leading: boolean;
  /** Constellations whose chain fired, waiting for their fireworks to finish (game time fired). */
  charting: Map<string, number>;
  /** Star info (loaded in the background; null until then). */
  info: StarInfoTable | null;
  /** Stars inspected this session. */
  inspected: Set<string>;
  scan: ScanState;
  /** The first-flight tour, while it runs (null when done, skipped, or had before). */
  flight: Flight | null;
  /** The menu's skip count already handled. */
  tourSkips: number;
}

export function createCorWatch(provider?: CorProvider): CorWatch {
  const memory = loadMemory();
  const c: CorWatch = {
    director: createDirector(),
    provider: provider ?? createScriptedCor(memory),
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
    offering: false,
    leading: false,
    charting: new Map(),
    info: null,
    inspected: new Set(),
    scan: { target: null, near: 0, progress: 0, logged: null, stamps: [] },
    flight: null,
    tourSkips: useCorMenu.getState().tourSkips,
  };
  loadStarInfo().then((t) => { c.info = t; }).catch((err) => console.warn("C.O.R: no star info", err));
  // The star log carries over from earlier visits
  if (memory.stars.length) useSurveyStore.getState().addInspectedStars(memory.stars);
  // …and into the Index's log (undated: C.O.R kept what, not when)
  useSurveyLog.getState().seed(memory.stars, memory.sights);
  return c;
}

/** The tour's over (finished or skipped): remembered, and her usual voice comes back. */
function endFlight(c: CorWatch) {
  c.flight = null;
  c.memory.flight = FIRST_FLIGHT.length;
  saveMemory(c.memory);
}

/** The player asked C.O.R for directions. */
export function askCor(c: CorWatch) {
  c.asked = true;
}

/** The Index is complete: she offers the finale. */
export function offerFinale(c: CorWatch) {
  c.offering = true;
}

/** One of C.O.R's finale lines (its start, its end), said now. */
export function finaleTalk(c: CorWatch, which: keyof typeof FINALE_TALK) {
  say(c.director, FINALE_TALK[which], c.time);
  // The player had no stick through the jumps: that wasn't idling
  c.idleFor = 0;
}

/** The finale is starting: she says her lead-in. */
export function leadFinale(c: CorWatch) {
  c.leading = true;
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

function context(c: CorWatch, w: World, sky: Sky): CorContext {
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

/** Scan range of a sight: its body, within limits. */
const sightReach = (s: Sight) => Math.min(SIGHT_REACH_MAX, Math.max(SIGHT_REACH_MIN, s.r));

/**
 * Read out star `i` (a finished star with star info) if it isn't in the
 * survey log yet: logs it and queues the readout. False if there's nothing
 * to read. Once logged (this visit or an earlier one) it's only read again
 * when asked (C / Hint): owner, 2026-12-10, "cor scans twice".
 */
function inspect(c: CorWatch, sky: Sky, i: number, events: CorEvent[]): boolean {
  const star = starRef(sky, i);
  const info = star && c.info?.[String(star.gameId)];
  if (!star || !info) return false;
  const key = String(star.gameId);
  if (c.inspected.has(key) || useSurveyLog.getState().stars[key]) return false;
  c.inspected.add(key);
  const first = !c.memory.stars.map(String).includes(key);
  if (first) { c.memory.stars.push(star.gameId); saveMemory(c.memory); }
  useSurveyStore.getState().addInspectedStars([star.gameId]);
  stamp(c, star.name ?? info.designation ?? key);
  useSurveyLog.getState().scanStar(star.gameId);
  events.push({ type: "inspect", star, info, first });
  return true;
}

/**
 * The scanner (Index step 2): find the nearest unlogged sight, or star of a
 * charted constellation, within ping range; in its scan range, in free flight,
 * fill the scan over SCAN_TIME (it drains if you leave), then log it and let
 * C.O.R say her piece.
 */
function stepScan(c: CorWatch, w: World, sky: Sky, sights: Sight[], dt: number, events: CorEvent[]) {
  const log = useSurveyLog.getState();
  const m = w.flight.moth;
  let best: ScanTarget | null = null, bestGap = PING_RANGE;
  const consider = (t: ScanTarget) => {
    const gap = Math.hypot(t.at.x - m.x, t.at.y - m.y) - t.reach;
    if (gap < bestGap) { bestGap = gap; best = t; }
  };
  for (const s of sights) {
    if (!log.sights[s.id]) consider({ kind: "sight", key: s.id, name: s.name, at: s.at, reach: sightReach(s) });
  }
  if (c.info) {
    for (const i of w.silk.finished) {
      const st = sky.stars[i];
      if (!st || log.stars[String(st.gameId)] || !c.info[String(st.gameId)]) continue;
      consider({ kind: "star", key: String(i), name: st.name ?? String(st.gameId), at: { x: st.x, y: st.y }, reach: st.r + STAR_REACH });
    }
  }
  const sc = c.scan;
  const target = best as ScanTarget | null;
  if (target?.key !== sc.target?.key) sc.progress = 0;
  sc.target = target;
  sc.near = target ? Math.max(0, Math.min(1, 1 - bestGap / PING_RANGE)) : 0;
  const inRange = !!target && bestGap <= 0 && w.silk.phase === "follow";
  sc.progress = inRange ? sc.progress + dt / SCAN_TIME : Math.max(0, sc.progress - dt / SCAN_TIME * 2);
  if (!target || sc.progress < 1) return;

  // Scanned: into the log, and her line
  sc.progress = 0;
  sc.logged = { at: target.at, reach: target.reach, time: c.time, kind: target.kind };
  if (target.kind === "star") {
    // (inspect stamps it)
    const id = sky.stars[Number(target.key)].gameId;
    if (!inspect(c, sky, Number(target.key), events)) {
      stamp(c, target.name);
      useSurveyLog.getState().scanStar(id);
    }
    songUnlock(`s:${id}`); // its note again (owner, 2026-12-08)
  } else {
    stamp(c, target.name);
    const s = sights.find((x) => x.id === target.key)!;
    c.seen.add(s.id);
    const visits = c.memory.sights[s.id] ?? 0;
    events.push({ type: "sight", sight: s, visits });
    log.seeSight(s.id, visits + 1);
    songUnlock(`o:${s.id}`); // its stretch of the song
  }
}

// ─── Each frame ──────────────────────────────────────────────────────────────

/**
 * Step C.O.R. `notes`: the world's events since last frame; `inputActive`:
 * the player is steering / holding; `sights`: what's out there to remark on.
 */
export function stepCor(
  c: CorWatch, w: World, sky: Sky, notes: WorldNote[], dt: number,
  opts: { playing: boolean; inputActive: boolean; view: View; sights: Sight[]; latchRange: number; silent?: boolean; scriptOnly?: boolean },
) {
  const { playing, view } = opts;
  corAnchor.live = playing;
  // Scripted only (the finale before its music): what's been said to her plays out; the world gets no remarks, no scanning
  if (playing && opts.scriptOnly && !opts.silent) {
    c.time += dt;
    c.scan.target = null; c.scan.near = 0; c.scan.progress = 0;
    // Only the finale's own lines: whatever else was waiting (a tutorial line, a remark) is dropped
    c.director.queue = c.director.queue.filter((q) => q.line.id.startsWith("finale"));
    stepDirector(c.director, c.time);
    publish(c, w, view);
    return;
  }
  // Off, or silent (the finale: she's playing the song): no lines, no scanning
  if (!playing || opts.silent) {
    if (c.director.current || c.director.queue.length) hush(c.director, c.time);
    // Her scanner stands down too (picks up again after)
    c.scan.target = null; c.scan.near = 0; c.scan.progress = 0;
    publish(c, w, view);
    return;
  }
  c.time += dt;

  const events: CorEvent[] = [];
  let ctx: CorContext | null = null;
  const ctxNow = () => (ctx ??= context(c, w, sky));

  if (!c.started) {
    c.started = true;
    // Constellations already finished in earlier visits
    const fin = new Set(finishedStars(w.run, w.stars));
    for (const [group, idx] of sky.groups) if (idx.every((i) => fin.has(i))) c.done.add(group);
    // First flight: not had yet, or left halfway
    const at = c.memory.flight ?? 0;
    if (at < FIRST_FLIGHT.length) {
      c.flight = createFlight(at);
      flightBefore(c.flight, c.done.size);
      for (const k of TOUR_REPLACES) if (!c.memory.once.includes(k)) c.memory.once.push(k);
      c.memory.flight = at;
    }
    // A new tour's first step says hello instead
    if (!(c.flight && at === 0)) events.push({ type: "session_start", returning: c.memory.sessions > 0 });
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
        // Back on a charted star not logged yet: latching completes the scan
        // (the one her scanner may have started on the way in), one readout;
        // after that it's just a slingshot
        if (finished && inspect(c, sky, n.star, events)) {
          const st = sky.stars[n.star];
          c.scan.progress = 0;
          c.scan.logged = { at: { x: st.x, y: st.y }, reach: st.r + STAR_REACH, time: c.time, kind: "star" };
          songUnlock(`s:${st.gameId}`); // its note, as the scanner gives it
        } else events.push({ type: "latched", star, finished });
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
        if (g) {
          if (!useSurveyLog.getState().constellations[g]) stamp(c, CONSTELLATION_NAMES[g] ?? g);
          useSurveyLog.getState().chart(g, w.silk.frozen);
        }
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

  if (c.offering) {
    c.offering = false;
    events.push({ type: "finale_offer" });
  }
  if (c.leading) {
    c.leading = false;
    events.push({ type: "finale_lead" });
  }
  if (c.asked) {
    c.asked = false;
    events.push({ type: "ask" });
  }

  // Scanning: the nearest unlogged thing pings; in range, in free flight, she scans it
  stepScan(c, w, sky, opts.sights, dt, events);

  // A logged sight's next fact, once a session, when you're at it again
  c.sightClock += dt;
  if (c.sightClock >= SIGHT_EVERY && quietFor(c.director, c.time) >= SIGHT_QUIET && !c.director.queue.length) {
    c.sightClock = 0;
    const logged = useSurveyLog.getState().sights;
    for (const s of opts.sights) {
      if (c.seen.has(s.id) || !logged[s.id]) continue;
      if (Math.hypot(s.at.x - w.flight.moth.x, s.at.y - w.flight.moth.y) <= sightReach(s)) {
        c.seen.add(s.id);
        const visits = c.memory.sights[s.id] ?? 0;
        events.push({ type: "sight", sight: s, visits });
        useSurveyLog.getState().seeSight(s.id, visits + 1);
        break;
      }
    }
  }

  // Small talk in a long quiet stretch of free flight
  if (!events.length && w.silk.phase === "follow" && quietFor(c.director, c.time) > CHATTER_AFTER) {
    events.push({ type: "chatter" });
  }

  const clock = () => c.time;
  const floor = useCorMenu.getState().hushed ? HUSHED_FLOOR : 0;
  const menu = useCorMenu.getState();
  if (c.flight && menu.tourSkips !== c.tourSkips) endFlight(c);
  c.tourSkips = menu.tourSkips;
  const touring = c.flight;
  if (touring) {
    flightSaw(touring, events);
    // On the tour she waits quietly: no small talk or nudges, only what matters
    // (milestones, answers when asked, and a scanned sight's fact: the scan step's reward)
    for (const e of events) {
      if (e.type === "chatter" || e.type === "idle") continue;
      tell(c.director, c.provider, e, ctxNow(), c.time, clock, e.type === "sight" ? floor : Math.max(floor, HUSHED_FLOOR));
    }
    const x = ctxNow();
    const inReach = scannable && !c.done.has(sky.stars[near!.star]?.group ?? "");
    const { lines, finished } = stepFlight(touring, c.time, w, sky, {
      sights: opts.sights, inReach,
      next: x.tying?.next?.at ?? x.next?.at,
      quiet: !c.director.current && !c.director.queue.length,
      fill: (t) => t.replace(/\{const\}/g, x.tying?.name ?? x.next?.name ?? ""),
    });
    say(c.director, lines, c.time);
    if (finished) endFlight(c);
    else if (touring.step !== c.memory.flight) { c.memory.flight = touring.step; saveMemory(c.memory); }
  } else {
    for (const e of events) tell(c.director, c.provider, e, ctxNow(), c.time, clock, floor);
  }
  menu.setTouring(!!c.flight);
  // A line that got no answer still shouldn't trigger chatter straight away
  if (events.some((e) => e.type === "chatter")) c.director.quietSince = c.time;

  stepDirector(c.director, c.time);
  publish(c, w, view);
}

/** Current line → store (when it changes); butterfly + pointer → screen anchor. */
function publish(c: CorWatch, w: World, v: View) {
  const line = c.director.current;
  const key = line?.key ?? 0;
  if (key !== c.shownKey) {
    c.shownKey = key;
    useCorStore.getState().setLine(line);
    if (line) playCue("cor.say");
  }
  const X = (x: number) => (x - v.cx) * v.scale + v.w / 2;
  const Y = (y: number) => v.h / 2 - (y - v.cy) * v.scale;
  corAnchor.x = X(w.silk.butterfly.x);
  corAnchor.y = Y(w.silk.butterfly.y);
  corAnchor.w = v.w;
  corAnchor.h = v.h;
  corAnchor.point = line?.point ? { x: X(line.point.x), y: Y(line.point.y) } : null;
}

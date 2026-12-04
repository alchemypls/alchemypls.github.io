/**
 * Decides *when* C.O-R.I speaks: one line at a time, a short priority queue,
 * a breath between lines, and higher-priority lines cutting in on small talk.
 * Pure — the caller steps it with the game clock and shows `current`.
 */

import { CoriAnswer, CoriContext, CoriEvent, CoriLine, CoriProvider } from "./types";

/** Typing speed of the bubble (chars / s) — the director times lines with it. */
export const TYPE_RATE = 48;
/** Pause between one line ending and the next starting (s). */
const GAP = 0.7;
/** Queued lines go stale after this long (s) — old news isn't worth saying. Tutorial / milestones (priority ≥ 3) never do. */
const STALE = 6;
const KEEP_PRIORITY = 3;
const QUEUE_MAX = 3;
/** Remember this many recent line ids. */
const RECENT_MAX = 12;
/** An async (LLM) answer that takes longer than this is dropped. */
const ASYNC_TIMEOUT = 4;

export interface ShownLine extends CoriLine {
  /** Unique per showing (the same line can be shown twice). */
  key: number;
  /** Game time it started / ends. */
  start: number;
  end: number;
}

export interface Director {
  current: ShownLine | null;
  queue: { line: CoriLine; at: number }[];
  /** Game time the last line ended (for the gap). */
  quietSince: number;
  recent: string[];
  /** Answers pending from an async provider. */
  pending: number;
  nextKey: number;
}

export function createDirector(): Director {
  return { current: null, queue: [], quietSince: -Infinity, recent: [], pending: 0, nextKey: 1 };
}

/** How long a line stays up: typing time plus a read time that grows with length. */
export function lineDuration(line: CoriLine): number {
  const typing = line.text.length / TYPE_RATE;
  const read = line.hold ?? Math.min(7, 1.8 + line.text.length * 0.035);
  return typing + read;
}

function enqueueAll(d: Director, answer: CoriAnswer, now: number, floor: number) {
  if (!answer) return;
  const lines = (Array.isArray(answer) ? answer : [answer]).filter((l) => l.priority >= floor);
  // A sequence keeps its order: later lines queue a hair behind the first
  lines.forEach((l, i) => enqueue(d, l, now + i * 1e-3));
}

function enqueue(d: Director, line: CoriLine, now: number) {
  if (d.current && line.id === d.current.id) return;
  if (d.queue.some((q) => q.line.id === line.id)) return;
  // Cut in on a lower-priority line that's showing (tutorial and milestones
  // beat small talk; guidance beats remarks)
  if (d.current && line.priority > d.current.priority) {
    show(d, line, now);
    return;
  }
  d.queue.push({ line, at: now });
  d.queue.sort((a, b) => b.line.priority - a.line.priority || a.at - b.at);
  if (d.queue.length > QUEUE_MAX) d.queue.length = QUEUE_MAX;
}

function show(d: Director, line: CoriLine, now: number) {
  d.current = { ...line, key: d.nextKey++, start: now, end: now + lineDuration(line) };
  d.recent.push(line.id);
  if (d.recent.length > RECENT_MAX) d.recent.shift();
}

/** Hand an event to the provider; its answer joins the queue (lines under `floor` are dropped: she's hushed). */
export function tell(d: Director, provider: CoriProvider, event: CoriEvent, ctx: CoriContext, now: number, clock: () => number, floor = 0) {
  const ctxWithRecent = { ...ctx, recent: [...d.recent] };
  const answer = provider.respond(event, ctxWithRecent);
  if (answer && typeof (answer as Promise<CoriAnswer>).then === "function") {
    d.pending++;
    (answer as Promise<CoriAnswer>).then((a) => {
      d.pending--;
      const t = clock();
      if (t - now < ASYNC_TIMEOUT) enqueueAll(d, a, t, floor);
    }, () => { d.pending--; });
    return;
  }
  enqueueAll(d, answer as CoriAnswer, now, floor);
}

/** Say these lines (a scripted sequence that doesn't come from an event: the first-flight tour). */
export function say(d: Director, lines: CoriLine[], now: number) {
  enqueueAll(d, lines, now, 0);
}

/** Advance: end the current line when it's done, start the next after a breath. */
export function stepDirector(d: Director, now: number) {
  if (d.current && now >= d.current.end) {
    d.current = null;
    d.quietSince = now;
  }
  d.queue = d.queue.filter((q) => q.line.priority >= KEEP_PRIORITY || now - q.at < STALE);
  if (!d.current && d.queue.length && now - d.quietSince >= GAP) {
    show(d, d.queue.shift()!.line, now);
  }
}

/** Seconds since C.O-R.I last said anything (0 while talking). */
export function quietFor(d: Director, now: number): number {
  return d.current ? 0 : now - d.quietSince;
}

/** Drop everything (leaving the game). */
export function hush(d: Director, now: number) {
  d.current = null;
  d.queue = [];
  d.quietSince = now;
}

/**
 * The survey's song (owner, 2026-11-27): Chopin's Étude Op. 25 No. 5, one
 * stretch per unlock, in the order the player unlocks things, so finishing
 * the Index plays the whole piece once. Then Cori plays it start to end
 * with a full firework display (the finale, run from SkyPlay).
 *
 * The unlocks share the piece out by beats (quarter notes):
 * - a star's firework: 1 beat (one melody note);
 * - a sight scanned: 3 beats (a bar);
 * - a constellation charted: the rest shared evenly — with 143 stars,
 *   30 sights and 13 constellations that's exactly 14 beats each, so the
 *   186 unlocks cover the 415 beats whatever order they come in.
 * Field notes don't play.
 *
 * Notes go through a queue pumped every frame (`pumpSong`), so a chain of
 * pops plays in tempo one after another instead of all at once.
 */

import { ETUDE, ETUDE_BEATS, ETUDE_BPM } from "./etude";
import { audioNow, playNote, stopNotes } from "@/components/shared/lib/sound";
import { useSurveyLog } from "@/store/surveyLog";

export type SlotKind = "star" | "constellation" | "sight";

/** Seconds per beat at the edition's tempo. */
const SPB = 60 / ETUDE_BPM;
const STAR_BEATS = 1;
const SIGHT_BEATS = 3;
/** Past this much waiting music (s), unlocks play faster until it catches up. */
const BACKLOG = 3;
/** Schedule notes this far ahead (s). */
const LOOKAHEAD = 1;
/** The finale starts this long after it's called (s). */
const FINALE_LEAD = 1.2;

let totals: Record<SlotKind, number> = { star: 143, constellation: 13, sight: 30 };
/** How many of each there are in this sky (SkyPlay, at load). */
export function setSongTotals(t: Record<SlotKind, number>) { totals = t; }

export const slotKind = (key: string): SlotKind => (key[0] === "p" ? "star" : key[0] === "c" ? "constellation" : "sight");

function beatsFor(kind: SlotKind): number {
  if (kind === "star") return STAR_BEATS;
  if (kind === "sight") return SIGHT_BEATS;
  const rest = ETUDE_BEATS - totals.star * STAR_BEATS - totals.sight * SIGHT_BEATS;
  return Math.max(SIGHT_BEATS, rest / Math.max(1, totals.constellation));
}

/** The stretch of the piece (beats [b0, b1)) the k-th unlock in `order` plays. */
export function spanAt(order: readonly string[], k: number): [number, number] {
  let b0 = 0;
  for (let i = 0; i < k; i++) b0 += beatsFor(slotKind(order[i]));
  const len = beatsFor(slotKind(order[k]));
  b0 %= ETUDE_BEATS; // more unlocks than planned (a bigger sky): round again
  return [b0, Math.min(ETUDE_BEATS, b0 + len)];
}

/** The melody notes starting in [b0, b1); if none, the note still sounding at b0. */
function notesIn(b0: number, b1: number): { t: number; m: number; d: number }[] {
  const out = ETUDE.filter(([t]) => t >= b0 - 1e-6 && t < b1 - 1e-6).map(([t, m, d]) => ({ t, m, d }));
  if (out.length) return out;
  let held = ETUDE[0];
  for (const n of ETUDE) { if (n[0] <= b0) held = n; else break; }
  return [{ t: b0, m: held[1], d: Math.min(held[2], b1 - b0) }];
}

// ── The queue ──────────────────────────────────────────────────────────────

const queue: { m: number; at: number; d: number }[] = [];
let cursor = 0;

/** Play beats [b0, b1) after whatever's already queued. */
function queueSpan(b0: number, b1: number) {
  const now = audioNow();
  if (now === null) return;
  const start = Math.max(now + 0.03, cursor);
  const rate = start - now > BACKLOG ? 1.5 : 1;
  for (const n of notesIn(b0, b1)) queue.push({ m: n.m, at: start + ((n.t - b0) * SPB) / rate, d: (n.d * SPB) / rate });
  cursor = start + ((b1 - b0) * SPB) / rate;
}

/** Hand the next notes to the audio (call every frame). */
export function pumpSong() {
  const now = audioNow();
  if (now === null) return;
  while (queue.length && queue[0].at < now + LOOKAHEAD) {
    const n = queue.shift()!;
    if (n.at > now - 0.05) playNote(n.m, Math.max(n.at, now), n.d);
  }
}

/** Stop the song: drop what's queued and cut what's already sounding. */
export function stopSong() {
  queue.length = 0;
  cursor = 0;
  finale = null;
  stopNotes();
}

/** Something was unlocked: log it in the song and play its stretch (once ever). */
export function songUnlock(key: string) {
  const log = useSurveyLog.getState();
  const k = log.addToSong(key);
  if (k === null) return;
  const [b0, b1] = spanAt(useSurveyLog.getState().song, k);
  queueSpan(b0, b1);
}

// ── The finale ─────────────────────────────────────────────────────────────

let finale: { start: number; audio: boolean } | null = null;
const clock = (audio: boolean) => (audio ? audioNow() ?? performance.now() / 1000 : performance.now() / 1000);

/** How long the finale runs (s): the lead-in and the whole piece. */
export const FINALE_TIME = FINALE_LEAD + ETUDE_BEATS * SPB;

/**
 * Cori plays it all: the whole melody from the top, at tempo. Returns when
 * each unlock's stretch comes round (s after now), in the player's order,
 * for the fireworks.
 */
export function startFinale(order: readonly string[]): { key: string; at: number; dur: number }[] {
  stopSong();
  const now = audioNow();
  finale = { start: (now ?? performance.now() / 1000) + FINALE_LEAD, audio: now !== null };
  if (now !== null) for (const [t, m, d] of ETUDE) queue.push({ m, at: finale.start + t * SPB, d: d * SPB });
  return order.map((key, k) => {
    const [b0, b1] = spanAt(order, k);
    return { key, at: FINALE_LEAD + b0 * SPB, dur: (b1 - b0) * SPB };
  });
}

/** The finale's lead-in before the first note (s). */
export { FINALE_LEAD };

/** Seconds since the finale was started (its lead-in included), or null when none is playing. */
export function finaleElapsed(): number | null {
  if (!finale) return null;
  return clock(finale.audio) - (finale.start - FINALE_LEAD);
}

export function endFinale() { finale = null; }

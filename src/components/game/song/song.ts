/**
 * The survey's song (owner, 2026-11-27): Chopin's Étude Op. 25 No. 5, one
 * stretch per unlock, in the order the player unlocks things, so finishing
 * the Index plays the whole piece once. Then Cori plays it start to end
 * with a full firework display (the finale, run from SkyPlay), on Edward
 * Neeman's recording (song/recording.ts).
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
import { RECORDING } from "./recording";
import { audioNow, loadRecording, playNote, playRecording, stopNotes } from "@/components/shared/lib/sound";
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
  excerpt = null;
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

// The finale plays Neeman's recording (owner, 2026-11-30), so its time runs
// on his beats, not the edition's ♩184: slower through B, a held last chord.

/** Seconds from the recording's first note to score beat `b` (fractions between beats). */
function recSec(b: number): number {
  const B = RECORDING.beats, n = B.length - 1;
  const i = Math.max(0, Math.min(n - 1, Math.floor(b)));
  return B[i] + (B[i + 1] - B[i]) * (b - i) - B[0];
}

/** start: audio-clock time of the first note, null while the recording loads. */
let finale: { start: number | null; audio: boolean } | null = null;
const clock = (audio: boolean) => (audio ? audioNow() ?? performance.now() / 1000 : performance.now() / 1000);

/** How long the finale runs (s): the lead-in and the recording to the end of its last chord's ring. */
export const FINALE_TIME = FINALE_LEAD + RECORDING.length - RECORDING.beats[0];

/**
 * Cori plays it all: the recording from the top. Returns when each unlock's
 * stretch comes round (s after the finale's clock starts), in the player's
 * order, for the fireworks and the ride. The clock holds at 0 while the
 * recording loads (the first finale fetches it); if it can't load, the
 * melody plays on the music box instead, in the recording's time.
 */
export function startFinale(order: readonly string[]): { key: string; at: number; dur: number }[] {
  stopSong();
  const me: { start: number | null; audio: boolean } = { start: null, audio: true };
  finale = me;
  // The player's accept is a gesture, so the sound is usually waking as this runs:
  // load first, then check. Still asleep (or none): the ride runs on the page's clock, silent.
  void loadRecording(RECORDING.url).then((buf) => {
    if (finale !== me) return; // left while it loaded
    const t = audioNow();
    if (t === null) { me.audio = false; me.start = performance.now() / 1000 + FINALE_LEAD; return; }
    me.start = t + FINALE_LEAD;
    if (buf) playRecording(buf, me.start - RECORDING.beats[0]);
    else for (const [b, m, d] of ETUDE) queue.push({ m, at: me.start + recSec(b), d: recSec(b + d) - recSec(b) });
  });
  return order.map((key, k) => {
    const [b0, b1] = spanAt(order, k);
    return { key, at: FINALE_LEAD + recSec(b0), dur: recSec(b1) - recSec(b0) };
  });
}

/** The finale's lead-in before the first note (s). */
export { FINALE_LEAD };

/** Seconds since the finale's clock started (its lead-in included; 0 while loading), or null when none is playing. */
export function finaleElapsed(): number | null {
  if (!finale) return null;
  if (finale.start === null) return 0;
  return clock(finale.audio) - (finale.start - FINALE_LEAD);
}

export function endFinale() { finale = null; }

// ── Excerpts (a scene prototyped on its own, e.g. the coda) ────────────────

/**
 * The show plays the recording's slowed copy (RECORDING.show: pitch kept),
 * so its clock runs at SHOW_TEMPO: recording seconds pass that much slower
 * than real ones. Everything the show times stays in recording seconds.
 */
export const SHOW_TEMPO = RECORDING.show.tempo;

/** at: clock time the excerpt's `from` plays, null while it loads. */
let excerpt: { from: number; at: number | null; audio: boolean } | null = null;

/** Play the recording from `from` s (recording time, negative for a lead-in; after it loads, a lead of 0.3 s), slowed to SHOW_TEMPO. */
export function startExcerpt(from: number) {
  stopSong();
  const now = audioNow();
  const me: { from: number; at: number | null; audio: boolean } = { from, at: null, audio: now !== null };
  excerpt = me;
  if (now === null) { me.at = performance.now() / 1000 + 0.3; return; }
  void loadRecording(RECORDING.show.url).then((buf) => {
    const t = audioNow();
    if (excerpt !== me || t === null) return;
    me.at = t + 0.3;
    // From before the recording's start (the show's opening): it comes in on its 0 s
    if (buf) playRecording(buf, t + 0.3 + Math.max(0, -from) / SHOW_TEMPO, 0.9, Math.max(0, from) / SHOW_TEMPO);
  });
}

/** Where the excerpt is in the recording (recording s), held just before its start while it loads; null when none plays. */
export function excerptTime(): number | null {
  if (!excerpt) return null;
  if (excerpt.at === null) return excerpt.from - 0.3 * SHOW_TEMPO;
  return excerpt.from + (clock(excerpt.audio) - excerpt.at) * SHOW_TEMPO;
}

export function endExcerpt() { excerpt = null; }

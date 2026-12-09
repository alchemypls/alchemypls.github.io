/**
 * The survey's music. Unlocks (owner, 2026-12-07): any piano notes, as long
 * as they sound whole. Only the finale has to be Chopin (Étude Op. 25 No. 5,
 * on Edward Neeman's recording: song/recording.ts, run from SkyPlay).
 *
 * - A constellation's chain: one note per star's firework, a short phrase in
 *   the étude's key (E minor) sized to its stars, bars of three rising
 *   through Em, C, Am and B, so the last star lands on D#; then, after a
 *   beat's rest, its charting plays the finish: E, left to ring. Triangulum
 *   (3 stars): F#, B, D# … E ("bing-bing-bing--bing", the owner's).
 * - A sight scanned: E, G, B up, the chord on its own.
 * Each plays once ever (the survey log's `song`). Field notes don't play.
 * (Before: every unlock played the next stretch of the étude, which cut
 * phrases off mid-way.)
 *
 * Notes go through a queue pumped every frame (`pumpSong`), so a chain of
 * pops plays in tempo one after another instead of all at once.
 */

import { RECORDING } from "./recording";
import { audioNow, loadRecording, playNote, playRecording, stopNotes } from "@/components/shared/lib/sound";
import { useSurveyLog } from "@/store/surveyLog";

/** Seconds per beat (the étude's quarter = 184). */
const SPB = 60 / 184;
/** Past this much waiting music (s), unlocks play faster until it catches up. */
const BACKLOG = 3;
/** Schedule notes this far ahead (s). */
const LOOKAHEAD = 1;
/** The finish: the beats' rest before it, how long it rings (beats), the note (E5). */
const FINISH_REST = 1, FINISH_RING = 2, FINISH = 76;

/** The bars a chain's phrase is made of (MIDI, rising), from its end back: B, Am, C, Em, then round again. */
const BARS_FROM_END: readonly (readonly number[])[] = [
  [66, 71, 75], // B: F# B D#, up to the leading note
  [69, 72, 76], // Am
  [64, 67, 72], // C
  [64, 67, 71], // Em
];

/** A chain of `n` stars: its notes, in pop order. */
export function chainPhrase(n: number): number[] {
  const out: number[] = [];
  for (let bar = 0; out.length < n; bar++) out.unshift(...BARS_FROM_END[bar % BARS_FROM_END.length]);
  return out.slice(out.length - n); // a short first bar: its last notes
}

const SIGHT: readonly number[] = [64, 67, 71];

/** Each star (by game id, as in its p: key): its constellation and how many stars that has. SkyPlay sets it at load. */
let starGroups = new Map<string, { group: string; size: number }>();
export function setSongSky(stars: Map<string, { group: string; size: number }>) { starGroups = stars; }

// ── The queue ──────────────────────────────────────────────────────────────

const queue: { m: number; at: number; d: number }[] = [];
let cursor = 0;

/** Play `notes` (MIDI, `beats` long each) after whatever's queued, `rest` beats after it. */
function queueNotes(notes: readonly number[], beats = 1, rest = 0) {
  const now = audioNow();
  if (now === null) return;
  const start0 = Math.max(now + 0.03, cursor);
  const rate = start0 - now > BACKLOG ? 1.5 : 1;
  const step = (beats * SPB) / rate, start = start0 + (rest * SPB) / rate;
  notes.forEach((m, i) => queue.push({ m, at: start + i * step, d: step }));
  cursor = start + notes.length * step;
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
  excerpt = null;
  stopNotes();
}

/** A star's note: its place in its constellation's phrase (by when its p: key went into the song). */
function starNote(id: string): number {
  const at = starGroups.get(id);
  if (!at) return FINISH;
  const song = useSurveyLog.getState().song;
  let k = 0;
  for (const s of song) {
    if (s === `p:${id}`) break;
    if (s[0] === "p" && starGroups.get(s.slice(2))?.group === at.group) k++;
  }
  const phrase = chainPhrase(at.size);
  return phrase[Math.min(k, phrase.length - 1)];
}

/**
 * Something was unlocked, its notes once ever: p: a star's firework (its
 * note in its constellation's phrase), c: a constellation charted (the one
 * finishing note), o: a sight (E-G-B), s: a star surveyed (owner, 2026-12-08:
 * its own note again, from its phrase).
 */
export function songUnlock(key: string) {
  const log = useSurveyLog.getState();
  if (log.addToSong(key) === null) return;
  if (key[0] === "c") queueNotes([FINISH], FINISH_RING, FINISH_REST);
  else if (key[0] === "o") queueNotes(SIGHT);
  else queueNotes([starNote(key.slice(2))]);
}

const clock = (audio: boolean) => (audio ? audioNow() ?? performance.now() / 1000 : performance.now() / 1000);

// ── The show (the finale): the recording, from any point ───────────────────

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
  const me: { from: number; at: number | null; audio: boolean } = { from, at: null, audio: true };
  excerpt = me;
  // Started from a gesture (her offer taken up), the sound is usually waking as this runs:
  // load first, then check. Still asleep (or none): the show runs on the page's clock, silent.
  void loadRecording(RECORDING.show.url).then((buf) => {
    if (excerpt !== me) return; // left while it loaded
    const t = audioNow();
    if (t === null) { me.audio = false; me.at = performance.now() / 1000 + 0.3; return; }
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

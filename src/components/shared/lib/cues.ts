/**
 * Every sound in the site and the game, by moment (todo 6; the list is the
 * sound doc, https://claude.ai/artifact/LcnjTCCnaqP6j2D2U5cxJx). Played on
 * the soft piano (sound.ts), in E minor, the étude's key, so the indicators
 * sit inside the music (owner, 2026-12-04). Swap a cue's tones here; the
 * callers don't change. Only game indicators live here: every unlock's
 * music is the song (game/song), and there are no space or ambient sounds
 * (owner, 2026-11-27).
 *
 * Pitch: `semi` = semitones from C5 (callers can shift a whole cue). In
 * E minor from C5: B4 −1, C5 0, D5 2, E5 4, F♯5 6, G5 7, A5 9, B5 11,
 * C6 12, D6 14, E6 16. `at` = seconds after the cue starts. `gap` = the
 * least time between two plays of the same cue (s).
 */

export interface Tone {
  voice: "piano" | "blip" | "chime";
  at?: number;
  semi?: number;
  /** Seconds (piano: how long the key is held before the damper). */
  dur?: number;
  /** 0–1 before the master volume. */
  gain?: number;
  /** blip: slide this many semitones over its length (the piano can't). */
  glide?: number;
}

export interface Cue {
  tones: Tone[];
  gap?: number;
}

const cue = (tones: Tone[], gap?: number): Cue => ({ tones, gap });

const piano = (semi: number, o: Omit<Tone, "voice" | "semi"> = {}): Tone => ({ voice: "piano", semi, ...o });
/** Notes one after another, `step` s apart. */
const run = (semis: number[], step: number, o: Omit<Tone, "voice" | "semi" | "at"> = {}): Tone[] =>
  semis.map((semi, i) => piano(semi, { at: i * step, ...o }));

/**
 * Off (owner, 2026-12-06: "take off all the sounds except unlocks and the
 * finale"). The unlocks' étude and the finale play through song.ts, not
 * these. The table stays so a cue can come back: list its id in CUES_ON.
 */
export const CUES_ON: ReadonlySet<string> = new Set<string>([]);

export const CUES = {
  // ── Silk (fireworks and charting play the song) ────────────────────────
  /** A knot: a low E. */
  "silk.knot": cue([piano(-8, { dur: 0.35, gain: 0.35 })]),
  "silk.land": cue([piano(11, { dur: 0.1, gain: 0.08 })]),
  "silk.miss": cue(run([-1, -5], 0.08, { dur: 0.15, gain: 0.08 }), 0.3),
  /** Reeling the silk back: a falling third. */
  "silk.recall": cue(run([7, 4], 0.07, { dur: 0.2, gain: 0.1 }), 0.2),
  "sling.launch": cue(run([-8, -1, 4], 0.045, { dur: 0.3, gain: 0.22 }), 0.2),
  /** Slamming into a star: E and F together, low, the étude's "wrong note". */
  slam: cue([piano(-20, { dur: 0.4, gain: 0.3 }), piano(-19, { dur: 0.4, gain: 0.25 })], 0.5),

  // ── C.O.R and the scanner ───────────────────────────────────────────────
  /** C.O.R talking: two soft high notes. */
  "cor.say": cue(run([11, 16], 0.07, { dur: 0.12, gain: 0.1 }), 0.3),
  /** The scanner's ping, from B5 (the caller steps it up the scale as you close in). */
  "scan.ping": cue([piano(11, { dur: 0.25, gain: 0.07 })], 0.3),
  "scan.start": cue(run([4, 7, 11, 16], 0.14, { dur: 0.9, gain: 0.05 }), 1),
  /** A star scanned into the Index (sights play their piece of the song instead). */
  "scan.logged": cue([piano(11, { dur: 0.5, gain: 0.14 }), piano(16, { at: 0.09, dur: 0.9, gain: 0.14 })], 0.3),
  nearby: cue([piano(11, { dur: 0.12, gain: 0.07 }), piano(11, { at: 0.25, dur: 0.12, gain: 0.045 })], 1),

  // ── Index and C.O.R's menu ──────────────────────────────────────────────
  "index.open": cue(run([4, 11], 0.06, { dur: 0.2, gain: 0.1 })),
  "index.close": cue(run([11, 4], 0.06, { dur: 0.2, gain: 0.09 })),
  "menu.open": cue([piano(7, { dur: 0.12, gain: 0.09 })]),
  "menu.pick": cue([piano(11, { dur: 0.1, gain: 0.09 })]),

  // ── Launch and disengage (the beam) ────────────────────────────────────
  /** The moth breaking into bits: a quick E minor run, up (launch) or down (home). */
  "beam.out": cue(run([4, 7, 11, 16], 0.05, { dur: 0.12, gain: 0.07 }), 0.5),
  "beam.home": cue(run([16, 11, 7, 4], 0.05, { dur: 0.12, gain: 0.07 }), 0.5),
  /** He's whole again. */
  "beam.built": cue([piano(16, { dur: 0.6, gain: 0.1 })], 0.5),

  // ── Site UI ────────────────────────────────────────────────────────────
  "ui.press": cue([piano(16, { dur: 0.06, gain: 0.07 })], 0.03),
  /** A step of the slider on C.O.R's arc. */
  "ui.step": cue([piano(11, { dur: 0.05, gain: 0.05 })], 0.03),
  "ui.section": cue([piano(11, { dur: 0.1, gain: 0.06 })], 0.15),
} satisfies Record<string, Cue>;

export type CueId = keyof typeof CUES;

/**
 * Every sound in the site and the game, by moment (todo 6; the list is the
 * sound doc, https://claude.ai/artifact/LcnjTCCnaqP6j2D2U5cxJx). TEMPORARY:
 * each cue is made of two stand-in voices (blip, chime, see sound.ts) so the
 * system can be heard and tuned. Swap a cue's tones here; the callers don't
 * change. Only game indicators live here: every unlock's music is the song
 * (game/song), and there are no space or ambient sounds (owner, 2026-11-27).
 *
 * Pitch: `semi` = semitones from C5 (callers can shift a whole cue, e.g. the
 * scanner's ping as you close in). `at` = seconds after the cue starts.
 * `gap` = the least time between two plays of the same cue (s).
 */

export interface Tone {
  voice: "blip" | "chime";
  at?: number;
  semi?: number;
  /** Seconds. */
  dur?: number;
  /** 0–1 before the master volume. */
  gain?: number;
  /** blip: slide this many semitones over its length. */
  glide?: number;
}

export interface Cue {
  tones: Tone[];
  gap?: number;
}

const cue = (tones: Tone[], gap?: number): Cue => ({ tones, gap });

export const CUES = {
  // ── Silk (fireworks and charting play the song) ────────────────────────
  "silk.knot": cue([{ voice: "blip", semi: -12, dur: 0.09, gain: 0.35 }]),
  "silk.land": cue([{ voice: "blip", semi: 12, dur: 0.05, gain: 0.12 }]),
  "silk.miss": cue([{ voice: "blip", semi: -5, dur: 0.12, gain: 0.1, glide: -5 }], 0.3),
  "silk.recall": cue([{ voice: "blip", semi: 7, dur: 0.16, gain: 0.1, glide: -12 }], 0.2),
  "sling.launch": cue([{ voice: "blip", semi: -7, dur: 0.22, gain: 0.3, glide: 19 }], 0.2),
  /** Slamming into a star: a soft comic boing. */
  slam: cue([{ voice: "blip", semi: -9, dur: 0.3, gain: 0.3, glide: -10 }], 0.5),

  // ── Cori and the scanner ───────────────────────────────────────────────
  "cori.say": cue([
    { voice: "blip", semi: 9, dur: 0.06, gain: 0.14 },
    { voice: "blip", semi: 14, at: 0.07, dur: 0.07, gain: 0.12 },
  ], 0.3),
  /** The scanner's ping (pitch rises as you close in, from the caller). */
  "scan.ping": cue([{ voice: "blip", semi: 7, dur: 0.18, gain: 0.08 }], 0.3),
  "scan.start": cue([{ voice: "blip", semi: 2, dur: 1.4, gain: 0.05, glide: 12 }], 1),
  /** A star scanned into the Index (sights play their piece of the song instead). */
  "scan.logged": cue([
    { voice: "chime", semi: 7, dur: 0.5, gain: 0.16 },
    { voice: "chime", semi: 12, at: 0.09, dur: 0.8, gain: 0.16 },
  ], 0.3),
  nearby: cue([
    { voice: "blip", semi: 7, dur: 0.1, gain: 0.08 },
    { voice: "blip", semi: 7, at: 0.25, dur: 0.1, gain: 0.05 },
  ], 1),

  // ── Index and Cori's menu ──────────────────────────────────────────────
  "index.open": cue([{ voice: "blip", semi: 0, dur: 0.12, gain: 0.12, glide: 7 }]),
  "index.close": cue([{ voice: "blip", semi: 7, dur: 0.1, gain: 0.1, glide: -7 }]),
  "menu.open": cue([{ voice: "blip", semi: 4, dur: 0.08, gain: 0.1 }]),
  "menu.pick": cue([{ voice: "blip", semi: 11, dur: 0.06, gain: 0.1 }]),

  // ── Launch and disengage (the beam) ────────────────────────────────────
  /** The moth breaking into bits: a quick digital scatter, up (launch) or down (home). */
  "beam.out": cue([0, 4, 7, 12].map((semi, i) => ({ voice: "blip" as const, semi, at: i * 0.05, dur: 0.05, gain: 0.08 })), 0.5),
  "beam.home": cue([12, 7, 4, 0].map((semi, i) => ({ voice: "blip" as const, semi, at: i * 0.05, dur: 0.05, gain: 0.08 })), 0.5),
  /** He's whole again. */
  "beam.built": cue([{ voice: "chime", semi: 7, dur: 0.5, gain: 0.12 }], 0.5),

  // ── Site UI ────────────────────────────────────────────────────────────
  "ui.press": cue([{ voice: "blip", semi: 12, dur: 0.04, gain: 0.1 }], 0.03),
  "ui.section": cue([{ voice: "blip", semi: 5, dur: 0.07, gain: 0.08 }], 0.15),
} satisfies Record<string, Cue>;

export type CueId = keyof typeof CUES;

"use client";

import { create } from "zustand";
import { loadJson, saveJson } from "@/components/game/io";
import { CUES, type CueId, type Tone } from "./cues";

/**
 * The sound system (todo 6). Everything that makes a sound calls
 * `playCue(id)`; what each cue sounds like lives in `cues.ts`, the one file
 * to change when the real sounds come. For now three temporary voices
 * stand in for all of them, synthesized here with Web Audio:
 * - blip: a short sine (UI, Cori, pings, plucks), with an optional glide;
 * - chime: a bell-ish triangle + its octave (logged, menus);
 * - (no whoosh: there's no air in space; the only sounds are the game's
 *   indicators and the song).
 *
 * The song (game/song) plays its notes through `playNote` on its own bus,
 * so the finale can be cut off when you leave.
 *
 * Browsers hold audio until the visitor clicks or presses a key, so the
 * context wakes on the first one; cues before that are dropped, not queued.
 * One mute (Cori's menu), remembered across visits. Reduced motion doesn't
 * change sound.
 */

const MUTE_KEY = "star-survey-muted";
/** Master volume, 0–1: quiet by default, mixed under the action. */
const MASTER = 0.5;
/** Pitch 0 = C5; cues give semitones from it. */
const BASE_HZ = 523.25;
/** At most this many tones sounding at once (a big chain stays a tune, not a wall). */
const MAX_VOICES = 24;

interface SoundState {
  muted: boolean;
  toggleMute: () => void;
}

export const useSound = create<SoundState>((set, get) => ({
  muted: loadJson(MUTE_KEY) === true,
  toggleMute: () => {
    const muted = !get().muted;
    saveJson(MUTE_KEY, muted);
    set({ muted });
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : MASTER, ctx.currentTime, 0.02);
  },
}));

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let songBus: GainNode | null = null;
let voices = 0;
const lastPlayed = new Map<CueId, number>();

function wake() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = useSound.getState().muted ? 0 : MASTER;
    master.connect(ctx.destination);
    songBus = ctx.createGain();
    songBus.connect(master);
  }
  if (ctx.state === "suspended") void ctx.resume();
}

let listening = false;
/** Wake the audio on the visitor's first click or key (call once, from the page). */
export function initSound() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  const opts = { capture: true, passive: true } as const;
  window.addEventListener("pointerdown", wake, opts);
  window.addEventListener("keydown", wake, opts);
}

const hz = (semi: number) => BASE_HZ * Math.pow(2, semi / 12);

/** An envelope gain: up in `attack`, down to silence by `dur`. */
function envelope(c: AudioContext, at: number, peak: number, attack: number, dur: number): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  return g;
}

function voice(c: AudioContext, out: AudioNode, t: Tone, at: number, semi: number, gain: number) {
  const f = hz(semi + (t.semi ?? 0));
  const peak = (t.gain ?? 0.3) * gain;
  voices++;
  const done = () => { voices--; };
  if (t.voice === "blip") {
    const dur = t.dur ?? 0.12;
    const o = c.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(f, at);
    if (t.glide) o.frequency.exponentialRampToValueAtTime(f * Math.pow(2, t.glide / 12), at + dur);
    const g = envelope(c, at, peak, 0.005, dur);
    o.connect(g).connect(out);
    o.onended = done;
    o.start(at); o.stop(at + dur + 0.02);
  } else if (t.voice === "chime") {
    const dur = t.dur ?? 0.9;
    const g = envelope(c, at, peak, 0.004, dur);
    g.connect(out);
    const a = c.createOscillator(), b = c.createOscillator(), bg = c.createGain();
    a.type = "triangle"; a.frequency.setValueAtTime(f, at);
    b.type = "sine"; b.frequency.setValueAtTime(f * 2.005, at);
    bg.gain.value = 0.35;
    a.connect(g); b.connect(bg).connect(g);
    a.onended = done;
    a.start(at); b.start(at); a.stop(at + dur + 0.02); b.stop(at + dur + 0.02);
  }
}

/** The audio clock now (s), or null before the first click / with no Web Audio. */
export function audioNow(): number | null {
  return ctx && ctx.state === "running" ? ctx.currentTime : null;
}

/**
 * One note of the song at audio time `at` (see audioNow), `dur` seconds
 * long. TEMPORARY voice, a soft music box (a triangle, its octave, a quick
 * fade), until the owner picks the real one. Does nothing when muted.
 */
export function playNote(midi: number, at: number, dur: number, gain = 0.22) {
  if (!ctx || !songBus || ctx.state !== "running" || useSound.getState().muted) return;
  if (voices >= MAX_VOICES) return;
  if (process.env.NODE_ENV !== "production") { const w = window as unknown as { __notes?: number }; w.__notes = (w.__notes ?? 0) + 1; }
  const f = 440 * Math.pow(2, (midi - 69) / 12);
  const len = Math.max(0.25, dur) + 0.5;
  const g = envelope(ctx, at, gain, 0.006, len);
  g.connect(songBus);
  const a = ctx.createOscillator(), b = ctx.createOscillator(), bg = ctx.createGain();
  a.type = "triangle"; a.frequency.setValueAtTime(f, at);
  b.type = "sine"; b.frequency.setValueAtTime(f * 2, at);
  bg.gain.value = 0.25;
  a.connect(g); b.connect(bg).connect(g);
  voices++;
  a.onended = () => { voices--; };
  a.start(at); b.start(at); a.stop(at + len + 0.02); b.stop(at + len + 0.02);
}

/** Cut off every song note still to come (leaving the finale). */
export function stopNotes() {
  if (!ctx || !master || !songBus) return;
  const old = songBus;
  old.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  setTimeout(() => old.disconnect(), 400);
  songBus = ctx.createGain();
  songBus.connect(master);
}

/**
 * Play a cue. `semi` shifts its pitch (semitones), `gain` scales it,
 * `delay` (s) starts it later. Quietly does nothing when muted, before the
 * first click, or when the same cue played less than its `gap` ago.
 */
export function playCue(id: CueId, opts: { semi?: number; gain?: number; delay?: number } = {}) {
  // Dev: what played, for tests that can't listen (window.__cues)
  if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
    const log = ((window as unknown as { __cues?: string[] }).__cues ??= []);
    log.push(ctx?.state === "running" ? id : `(${id})`);
  }
  if (!ctx || !master || ctx.state !== "running" || useSound.getState().muted) return;
  const cue = CUES[id];
  const now = ctx.currentTime;
  const gap = cue.gap ?? 0.05;
  if (now - (lastPlayed.get(id) ?? -Infinity) < gap) return;
  if (voices + cue.tones.length > MAX_VOICES) return;
  lastPlayed.set(id, now);
  const start = now + (opts.delay ?? 0) + 0.005;
  for (const t of cue.tones) voice(ctx, master, t, start + (t.at ?? 0), opts.semi ?? 0, opts.gain ?? 1);
}

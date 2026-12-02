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
  // Only inside a real user gesture: a browser shortcut's keydown (F5, the
  // DevTools keys) or a touch's pointerdown isn't one, and an AudioContext
  // made or resumed then stays suspended (Chrome warns "was not allowed to start")
  if (navigator.userActivation && !navigator.userActivation.isActive) return;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = useSound.getState().muted ? 0 : MASTER;
    master.connect(ctx.destination);
    songBus = ctx.createGain();
    songBus.connect(master);
    listen(songBus);
  }
  if (ctx.state === "suspended") void ctx.resume();
}

let listening = false;
/** Wake the audio on the visitor's first click or key (call once, from the page). */
export function initSound() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  const opts = { capture: true, passive: true } as const;
  // A mouse press counts on pointerdown; a touch only on its pointerup / click
  for (const type of ["pointerdown", "pointerup", "click", "keydown"]) window.addEventListener(type, wake, opts);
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

// ── Recordings (the finale's piano) ────────────────────────────────────────

const recordings = new Map<string, Promise<AudioBuffer | null>>();
const playingRecs = new Set<AudioBufferSourceNode>();

/**
 * Fetch and decode a recording (once per url; later calls share it). Null
 * when it can't be had: no audio yet (before the first click), offline, or
 * undecodable. A failed load isn't cached, so the next call tries again.
 */
export function loadRecording(url: string): Promise<AudioBuffer | null> {
  const had = recordings.get(url);
  if (had) return had;
  if (!ctx) return Promise.resolve(null);
  const c = ctx;
  const p = fetch(url)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((b) => c.decodeAudioData(b))
    .catch(() => { recordings.delete(url); return null; });
  recordings.set(url, p);
  return p;
}

/** Play a decoded recording on the song bus from audio time `at`, `offset` s into it (cut by stopNotes). */
export function playRecording(buf: AudioBuffer, at: number, gain = 0.9, offset = 0) {
  if (!ctx || !songBus) return;
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = buf;
  g.gain.value = gain;
  src.connect(g).connect(songBus);
  src.onended = () => { playingRecs.delete(src); };
  playingRecs.add(src);
  // Starting late (it loaded after `at`): skip ahead so it stays in time
  const late = Math.max(0, ctx.currentTime - at);
  src.start(Math.max(at, ctx.currentTime), Math.min(buf.duration, offset + late));
}

let analyser: AnalyserNode | null = null;
let levelBuf: Float32Array<ArrayBuffer> | null = null;
/** Hook the analyser onto the current song bus (it's replaced on every stop). */
function listen(bus: GainNode) {
  if (!ctx) return;
  if (!analyser) {
    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    levelBuf = new Float32Array(analyser.fftSize);
  }
  bus.connect(analyser);
}

/**
 * How loud the song is right now (RMS of the last ~23 ms, 0–1; a loud
 * piano chord is about 0.3). Before the mute, so the visuals that follow
 * the music still move when it's muted. 0 when nothing plays.
 */
export function songLevel(): number {
  if (!analyser || !levelBuf) return 0;
  analyser.getFloatTimeDomainData(levelBuf);
  let sum = 0;
  for (let i = 0; i < levelBuf.length; i++) sum += levelBuf[i] * levelBuf[i];
  return Math.sqrt(sum / levelBuf.length);
}

/** Cut off every song note still to come (leaving the finale). */
export function stopNotes() {
  // After the bus's fade below, so it doesn't click
  for (const s of playingRecs) { try { s.stop((ctx?.currentTime ?? 0) + 0.3); } catch { /* not started */ } }
  playingRecs.clear();
  if (!ctx || !master || !songBus) return;
  const old = songBus;
  old.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  setTimeout(() => old.disconnect(), 400);
  songBus = ctx.createGain();
  songBus.connect(master);
  listen(songBus);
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

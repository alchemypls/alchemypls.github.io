"use client";

import { create } from "zustand";
import { loadJson, saveJson } from "@/components/game/io";
import { CUES, CUES_ON, type CueId, type Tone } from "./cues";

/**
 * The sound system (todo 6). Everything that makes a sound calls
 * `playCue(id)`; what each cue sounds like lives in `cues.ts`. One
 * instrument (owner, 2026-12-04): a soft piano, so the game's indicators and
 * the song's unlocks sound like the étude, and the full sound (Neeman's
 * recording) is saved for the finale.
 * - piano: Salamander Grand Piano V3 by Alexander Holm (CC BY 3.0: credit
 *   required), a note every minor third from MIDI 39 to 99, trimmed to 2.4 s
 *   mono (public/audio/piano, ~340 KB, fetched when the audio wakes). Each
 *   note is the nearest sample re-pitched, through a gentle low-pass (soft).
 * - blip / chime: the synth stand-ins, kept as the fallback while the
 *   samples load (or if they can't).
 * (No whoosh: there's no air in space; the only sounds are the game's
 * indicators and the song.)
 *
 * The song (game/song) plays its notes through `playNote` on its own bus,
 * so the finale can be cut off when you leave.
 *
 * Browsers hold audio until the visitor clicks or presses a key, so the
 * context wakes on the first one; cues before that are dropped, not queued.
 * One mute (C.O.R's menu), remembered across visits. Reduced motion doesn't
 * change sound.
 */

const MUTE_KEY = "star-survey-muted";
/** Master volume, 0–1: quiet by default, mixed under the action. */
const MASTER = 0.5;
/** Pitch 0 = C5; cues give semitones from it. */
const BASE_HZ = 523.25;
/** At most this many tones sounding at once (a big chain stays a tune, not a wall). */
const MAX_VOICES = 24;

/** The piano's samples: MIDI notes, one every minor third. */
const PIANO_NOTES = Array.from({ length: 21 }, (_, i) => 39 + 3 * i);
/** The samples peak near −14 dB: lift them to sit at the gains the cues were tuned at. */
const PIANO_LIFT = 2.5;
/** Soft: a low-pass over every piano note, so the game stays under the finale's recording. */
const PIANO_TONE_HZ = 2800;
/** The damper: a held note fades with this time constant (s) once let go. */
const DAMP = 0.08;
/**
 * The unlocks' notes (owner, 2026-12-07: "softer, with a touch of fading
 * echo, resonant; it's very sharp"): darker, the hammer eased in, let ring,
 * and sent to the space (an echo and a short hall) besides the dry note.
 * 2026-12-08 ("lower the volume, and a touch softer"): about 5 dB quieter
 * (0.15 → 0.085), darker (1500 → 1100 Hz) and a slower hammer (25 → 45 ms).
 */
const NOTE = { tone: 1100, attack: 0.045, damp: 0.45, gain: 0.085, send: 0.55 } as const;
/** The space: an echo (s apart, each this much quieter, darker each time) and a hall (s long), at these levels. */
const ECHO_S = 0.34, ECHO_FB = 0.3, ECHO_TONE = 1400, ECHO_WET = 0.28, HALL_S = 2.4, HALL_WET = 0.32;

interface SoundState {
  muted: boolean;
  toggleMute: () => void;
}

export const useSound = create<SoundState>((set, get) => ({
  // Off until the page has loaded (loadSavedMute): the server can't read the
  // saved setting, and the first draw must match what it sent
  muted: false,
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
/** Where the unlocks' notes go for their echo and hall (to the master, so tails outlive a stop; mute still cuts them). */
let spaceSend: GainNode | null = null;
let voices = 0;
const lastPlayed = new Map<CueId, number>();
const piano = new Map<number, AudioBuffer>();
let pianoLoading = false;

/** Fetch the piano's samples (once; a note that fails stays missing and falls back to the synth). */
function loadPiano(c: AudioContext) {
  if (pianoLoading) return;
  pianoLoading = true;
  for (const m of PIANO_NOTES) {
    fetch(`/audio/piano/${m}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => c.decodeAudioData(b))
      .then((buf) => { piano.set(m, buf); })
      .catch(() => {});
  }
}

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
    spaceSend = makeSpace(ctx, master);
    loadPiano(ctx);
  }
  if (ctx.state === "suspended") void ctx.resume();
}

let listening = false;
/** Wake the audio on the visitor's first click or key (call once, from the page). */
/** Read the mute saved on an earlier visit (once the page has loaded: Home's effect). */
export function loadSavedMute() {
  useSound.setState({ muted: loadJson(MUTE_KEY) === true });
}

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

/** The space the unlocks ring in: an echo that darkens as it fades, and a short hall. Returns its input. */
function makeSpace(c: AudioContext, out: AudioNode): GainNode {
  const send = c.createGain();
  // Echo: a delay feeding back through a low-pass, so each repeat is softer and duller
  const delay = c.createDelay(1);
  delay.delayTime.value = ECHO_S;
  const fb = c.createGain();
  fb.gain.value = ECHO_FB;
  const dark = c.createBiquadFilter();
  dark.type = "lowpass";
  dark.frequency.value = ECHO_TONE;
  const echo = c.createGain();
  echo.gain.value = ECHO_WET;
  send.connect(delay);
  delay.connect(dark).connect(fb).connect(delay);
  dark.connect(echo).connect(out);
  // Hall: decaying noise as the impulse (stereo, each side its own), darkened after
  const len = Math.round(c.sampleRate * HALL_S);
  const ir = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  const hall = c.createConvolver();
  hall.buffer = ir;
  const hallTone = c.createBiquadFilter();
  hallTone.type = "lowpass";
  hallTone.frequency.value = 2200;
  const hallWet = c.createGain();
  hallWet.gain.value = HALL_WET;
  send.connect(hall).connect(hallTone).connect(hallWet).connect(out);
  return send;
}

/** How a piano note is shaped: low-pass (Hz), fade-in (s), damper (s), and its send to the space (0 = dry). */
type Shape = { tone: number; attack: number; damp: number; send: number };
const CUE_SHAPE: Shape = { tone: PIANO_TONE_HZ, attack: 0, damp: DAMP, send: 0 };

/**
 * A piano note: `midi` held from `at` for `dur` s, then damped. False when
 * no sample is near enough yet (still loading), so the caller can fall back.
 */
function pianoVoice(c: AudioContext, out: AudioNode, midi: number, at: number, dur: number, peak: number, shape: Shape = CUE_SHAPE): boolean {
  let best = -1;
  for (const m of piano.keys()) if (best < 0 || Math.abs(m - midi) < Math.abs(best - midi)) best = m;
  if (best < 0 || Math.abs(best - midi) > 2) return false;
  const buf = piano.get(best)!;
  const rate = Math.pow(2, (midi - best) / 12);
  const src = c.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = shape.tone;
  lp.Q.value = 0.5;
  const g = c.createGain();
  if (shape.attack > 0) {
    // The hammer eased in: softer onset, no click
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(peak * PIANO_LIFT, at + shape.attack);
  } else g.gain.setValueAtTime(peak * PIANO_LIFT, at);
  g.gain.setTargetAtTime(0, at + dur, shape.damp);
  src.connect(lp).connect(g).connect(out);
  if (shape.send > 0 && spaceSend) {
    const s = c.createGain();
    s.gain.value = shape.send;
    g.connect(s).connect(spaceSend);
  }
  voices++;
  src.onended = () => { voices--; };
  src.start(at);
  src.stop(Math.min(at + dur + shape.damp * 6, at + buf.duration / rate));
  return true;
}

function voice(c: AudioContext, out: AudioNode, t: Tone, at: number, semi: number, gain: number) {
  const f = hz(semi + (t.semi ?? 0));
  const peak = (t.gain ?? 0.3) * gain;
  if (t.voice === "piano" && pianoVoice(c, out, 72 + semi + (t.semi ?? 0), at, t.dur ?? 0.6, peak)) return;
  voices++;
  const done = () => { voices--; };
  if (t.voice === "blip" || t.voice === "piano") {
    const dur = t.voice === "piano" ? 0.15 : t.dur ?? 0.12;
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
 * long, on the soft piano (a music-box synth until its samples load). Does
 * nothing when muted.
 */
export function playNote(midi: number, at: number, dur: number, gain: number = NOTE.gain) {
  if (!ctx || !songBus || ctx.state !== "running" || useSound.getState().muted) return;
  if (voices >= MAX_VOICES) return;
  if (process.env.NODE_ENV !== "production") { const w = window as unknown as { __notes?: number }; w.__notes = (w.__notes ?? 0) + 1; }
  // Held a little past its length, like a light pedal
  if (pianoVoice(ctx, songBus, midi, at, Math.max(0.25, dur) + 0.15, gain, NOTE)) return;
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
  if (!CUES_ON.has(id)) return; // only the unlocks and the finale sound now (cues.ts)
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

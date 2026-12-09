"use client";

import { prefersReducedMotion } from "./motion";

/**
 * The projection (Projection): every overlay surface is projected from the
 * orb. This module is its one source: where the orb is, the pulse (the
 * update: a ring out from the orb at 1.4 px/ms), and the shared clock that
 * pulses every ~12 s (each pulse reseeds the shimmer, so it changes then).
 *
 * DOM surfaces read it through <Projection/> (CSS vars --ox / --oy per
 * surface; --pulse-r / --pulse-r2 written only on the elements that draw the
 * ring, never on <html>: an inherited variable there restyles the whole page
 * every frame); the game canvas reads `orbCenter()` and `pulseRadius()`
 * directly. Calm (reduced motion): no timed pulse; an event pulse lights
 * nothing (what it would draw in just fades).
 */

/** The pulse's speed, px per ms: the ring and the draw-in move together. */
export const PULSE_SPEED = 1.4;
/** Seconds between timed pulses (owner 2026-12-04: rarer, so a pulse reads as an event). */
const PULSE_EVERY = 40;
/** The repair echo: a second ring this long (ms) behind the pulse, sent only when something's cracked. */
export const ECHO_MS = 400;

// ── Cracks: an easter egg ────────────────────────────────────────────────
// Owner 2026-12-04: the projection runs clean most of the time; about once a
// minute something cracks (a UI surface or a mark on the game's avatars),
// the pulse comes, and it rebuilds. One budget for the UI (debris.ts) and the
// game canvas (canvasCracks.ts); the rest of the dropouts flicker.

/** Seconds between cracks, anywhere. */
const CRACK_EVERY: [number, number] = [45, 75];
/** The first one, this long after load. */
const FIRST_CRACK: [number, number] = [20, 50];
/** The pulse that rebuilds it comes this long (ms) after the crack: long enough to see the code spill. */
const REPAIR_AFTER: [number, number] = [2500, 4500];
const between = ([a, b]: [number, number]) => a + Math.random() * (b - a);
let nextCrackAt = -1;

/** May something crack now? (The budget: about one a minute.) */
export function crackAllowed(): boolean {
  const now = performance.now();
  if (nextCrackAt < 0) nextCrackAt = now + between(FIRST_CRACK) * 1000;
  return now >= nextCrackAt;
}

/** Something cracked: spend the budget, and send the pulse that rebuilds it. */
export function noteCrack() {
  nextCrackAt = performance.now() + between(CRACK_EVERY) * 1000;
  window.setTimeout(pulse, between(REPAIR_AFTER));
}

let orb = { x: 0, y: 0, r: 0 };
let pulseAt = -Infinity;
let pulseEnd = -Infinity;
let raf = 0;
const listeners = new Set<() => void>();

/** The elements that draw the pulse rings (globals.css: .projection-scan, .projection-lit). */
const ringEls = () => Array.from(document.querySelectorAll<HTMLElement>(".projection-scan, .projection-lit"));
/** Write a ring variable on just those elements. */
function setRing(els: HTMLElement[], name: string, px: string) {
  for (const el of els) el.style.setProperty(name, px);
}
const pulseListeners = new Set<() => void>();

/** Subscribe to pulse starts only (not orb moves): lines and marks light as the ring reaches them. */
export function onPulse(fn: () => void): () => void {
  pulseListeners.add(fn);
  return () => pulseListeners.delete(fn);
}

/** Subscribe to orb moves and pulse starts (surfaces re-measure). */
export function onProjection(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const notify = () => listeners.forEach((fn) => fn());

/** The orb's centre in viewport px (its fallback: 80 px in from the bottom-right). */
export function orbCenter(): { x: number; y: number; r: number } {
  if (orb.r || typeof window === "undefined") return orb;
  return { x: window.innerWidth - 80, y: window.innerHeight - 80, r: 0 };
}

/** OrbStick reports where it is. */
export function setOrbCenter(x: number, y: number, r: number) {
  if (x === orb.x && y === orb.y && r === orb.r) return;
  orb = { x, y, r };
  notify();
}

/** The pulse ring's radius now (px from the orb), or -1 when none is running. */
export function pulseRadius(now = performance.now()): number {
  return now < pulseEnd ? (now - pulseAt) * PULSE_SPEED : -1;
}

let echoAt = -Infinity;
let echoEnd = -Infinity;
let echoRaf = 0;

/** The repair echo's radius now, or -1. */
export function echoRadius(now = performance.now()): number {
  return now >= echoAt && now < echoEnd ? (now - echoAt) * PULSE_SPEED : -1;
}

/**
 * Send the repair echo (Projection, the cracks): a second, fainter ring
 * ECHO_MS behind the pulse that's just started. Call from an onPulse listener.
 */
export function echoPulse() {
  if (typeof window === "undefined" || prefersReducedMotion()) return;
  const els = ringEls();
  const far = Math.hypot(window.innerWidth, window.innerHeight) + 40;
  echoAt = pulseAt + ECHO_MS;
  echoEnd = echoAt + far / PULSE_SPEED;
  cancelAnimationFrame(echoRaf);
  const step = () => {
    const now = performance.now();
    if (now >= echoEnd) {
      setRing(els, "--pulse-r2", "-100px");
      return;
    }
    const r = echoRadius(now);
    setRing(els, "--pulse-r2", `${r < 0 ? -100 : r.toFixed(1)}px`);
    echoRaf = requestAnimationFrame(step);
  };
  echoRaf = requestAnimationFrame(step);
}

/** How long until the pulse ring reaches a point (ms), for a pulse starting now. */
export function pulseDelay(x: number, y: number): number {
  const o = orbCenter();
  return Math.hypot(x - o.x, y - o.y) / PULSE_SPEED;
}

/** Distance from the orb to the nearest point of a rect. */
export function rectDistance(r: DOMRect): number {
  const o = orbCenter();
  const dx = o.x - Math.min(Math.max(o.x, r.left), r.right);
  const dy = o.y - Math.min(Math.max(o.y, r.top), r.bottom);
  return Math.hypot(dx, dy);
}

/** Send a pulse out from the orb: on appear, section change, C.O.R landing, and the timed one. */
export function pulse() {
  if (typeof window === "undefined") return;
  notify(); // surfaces measure before the ring sets out
  if (prefersReducedMotion()) return;
  const root = document.documentElement;
  const far = Math.hypot(window.innerWidth, window.innerHeight) + 40;
  pulseAt = performance.now();
  pulseEnd = pulseAt + far / PULSE_SPEED;
  reseed();
  pulseListeners.forEach((fn) => fn());
  root.setAttribute("data-pulsing", "");
  const els = ringEls();
  cancelAnimationFrame(raf);
  const step = () => {
    const r = pulseRadius();
    if (r < 0) {
      root.removeAttribute("data-pulsing");
      setRing(els, "--pulse-r", "-100px");
      return;
    }
    setRing(els, "--pulse-r", `${r.toFixed(1)}px`);
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}

// ── The shimmer: three noise filters (near / mid / far from the orb) ───────

const SHIMMER_SCALES = [0.5, 1.4, 2.5]; // px of displacement, near → far
export const shimmerFilter = (level: 0 | 1 | 2) => `url(#proj-shimmer-${level})`;
export const SHIMMER_SCALE = SHIMMER_SCALES;

const turbulences = () =>
  typeof document === "undefined" ? [] : Array.from(document.querySelectorAll<SVGElement>("#proj-shimmer-defs feTurbulence"));

function reseed() {
  for (const t of turbulences()) t.setAttribute("seed", String(1 + Math.floor(Math.random() * 90)));
}

let clockUsers = 0;
let clockOff: (() => void) | null = null;

/**
 * The shared clock: the timed pulse. Ref-counted. (The shimmer used to drift
 * here too, rewriting the filters 5× a second; every filtered line repainted
 * each time, ~8 ms a frame on the site. Now it changes with each pulse's reseed.)
 */
export function startProjectionClock(): () => void {
  clockUsers += 1;
  if (!clockOff) {
    const timed = window.setInterval(() => {
      if (!prefersReducedMotion() && !document.hidden) pulse();
    }, PULSE_EVERY * 1000);
    clockOff = () => clearInterval(timed);
  }
  return () => {
    clockUsers -= 1;
    if (clockUsers <= 0 && clockOff) {
      clockOff();
      clockOff = null;
    }
  };
}

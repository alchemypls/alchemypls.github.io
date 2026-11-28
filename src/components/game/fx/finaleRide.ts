/**
 * The finale's camera ride (owner, 2026-11-27: "flow like a rollercoaster,
 * zoom around celestial object to object"). Every unlock is a stop on the
 * track, held for its stretch of the song; the camera never sits on one
 * but flows through them in a smoothed line:
 *
 * - where it looks is a time-blurred average of the stops around now
 *   (a Gaussian over each stop's stretch), so it drifts through a
 *   constellation's stars and swings across the sky between far ones;
 * - how far out it sits is the stops' own framing (close on a star), and
 *   only a fast swing (a long jump across the sky) pulls it out a little
 *   mid-flight before it dives back in.
 *
 * Pure: SkyPlay hands it the stops (sim units) and samples it each frame.
 */

export interface RideStop {
  /** When its stretch starts and how long it lasts (s from the finale's start). */
  at: number;
  dur: number;
  /** Where to look (sim units) and the half-height to frame it with. */
  x: number;
  y: number;
  half: number;
}

export interface RideView { x: number; y: number; half: number }

/** How far in time the camera looks around now (s): bigger = smoother, lazier. */
const BLUR = 0.45;
/** Swings faster than this (sim units / s) pull the camera out... */
const SWOOP_FROM = 25;
/** ...by this much half-height per unit / s over it... */
const SWOOP = 0.25;
/** ...to at most this many times the stops' own framing. */
const SWOOP_MAX = 2.2;
/** Samples per second (the track is built once, then read). */
const RATE = 15;

/** erf, to 1.5e-7 (Abramowitz & Stegun 7.1.26). */
function erf(x: number): number {
  const s = Math.sign(x), a = Math.abs(x), t = 1 / (1 + 0.3275911 * a);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return s * y;
}

function viewAt(stops: readonly RideStop[], t: number): RideView {
  const k = 1 / (BLUR * Math.SQRT2);
  let W = 0, x = 0, y = 0, half = 0;
  for (const s of stops) {
    // The stretch's share of the blur around t
    const w = 0.5 * (erf((s.at + s.dur - t) * k) - erf((s.at - t) * k));
    if (w < 1e-5) continue;
    W += w; x += w * s.x; y += w * s.y; half += w * Math.log(s.half);
  }
  if (W < 1e-9) {
    // Out past the ends: the nearest stop
    const s = t < (stops[0]?.at ?? 0) ? stops[0] : stops[stops.length - 1];
    return { x: s.x, y: s.y, half: s.half };
  }
  return { x: x / W, y: y / W, half: Math.exp(half / W) };
}

/** Build the track once; returns a sampler for any time (s). */
export function buildRide(stops: readonly RideStop[]): (t: number) => RideView {
  if (!stops.length) return () => ({ x: 0, y: 0, half: 1 });
  const end = Math.max(...stops.map((s) => s.at + s.dur));
  const n = Math.ceil(end * RATE) + 1;
  const track = Array.from({ length: n }, (_, i) => viewAt(stops, i / RATE));
  // A fast swing pulls out a little (by the speed through each sample)
  const out = track.map((v, i) => {
    const a = track[Math.max(0, i - 1)], b = track[Math.min(n - 1, i + 1)];
    const speed = Math.hypot(b.x - a.x, b.y - a.y) * RATE / Math.max(1, Math.min(n - 1, i + 1) - Math.max(0, i - 1));
    return Math.min(v.half * SWOOP_MAX, v.half + SWOOP * Math.max(0, speed - SWOOP_FROM));
  });
  // Smooth the pull-out so it eases in and out of each swing
  for (let pass = 0; pass < 3; pass++) for (let i = 1; i < n - 1; i++) out[i] = (out[i - 1] + out[i] * 2 + out[i + 1]) / 4;
  track.forEach((v, i) => { v.half = out[i]; });
  return (t) => {
    const f = Math.max(0, Math.min(n - 1, t * RATE)), i = Math.floor(f), u = f - i;
    const a = track[i], b = track[Math.min(n - 1, i + 1)];
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, half: a.half * Math.pow(b.half / a.half, u) };
  };
}

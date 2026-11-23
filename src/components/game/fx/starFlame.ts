/**
 * Star state — what a star looks like through its life (drawn as a small sun
 * by the WebGL shader in flameLayer.ts).
 *
 * Every state is the same object, a turning ball of plasma; only its activity
 * changes. Quiet while untied (dark mottled surface, faint glowing rim) → hot
 * spots wake and the rim brightens as its tie progresses → fully active once
 * knotted → the chain pop flares one spot and swells the ball → it settles to
 * a calmer active sun (tied). Colour comes from the star's spectral class.
 */

export type SpectralClass = "O" | "B" | "A" | "F" | "G" | "K" | "M";

/** [outer, mid, core] emission colours per spectral class. */
export const FLAME_COLORS: Record<SpectralClass, [string, string, string]> = {
  O: ["#4f6fff", "#9db4ff", "#eef3ff"],
  B: ["#5f86ff", "#aac4ff", "#f2f6ff"],
  A: ["#8fb0ff", "#d8e4ff", "#ffffff"],
  F: ["#f2d27a", "#fff1c4", "#ffffff"],
  G: ["#ffad42", "#ffdc8a", "#fff8e2"],
  K: ["#ff7f36", "#ffbd78", "#fff0d6"],
  M: ["#e2483a", "#ff9658", "#ffe0c4"],
};

/** The dark, cool surface between the bright regions, per spectral class. */
export const SURFACE_COLORS: Record<SpectralClass, string> = {
  O: "#1c2352",
  B: "#1f2754",
  A: "#2a2c54",
  F: "#3b2c46",
  G: "#3a2244",
  K: "#3c1d34",
  M: "#361626",
};

/** First letter of a spectral type string ("K3III" → "K"); G if unknown. */
export function spectralClass(spect: string | undefined): SpectralClass {
  const c = (spect ?? "").trim().charAt(0).toUpperCase();
  return (c in FLAME_COLORS ? c : "G") as SpectralClass;
}

export interface FlameState {
  /** Ball radius × the star's radius: 1 at rest … ~1.35 at the pop peak. */
  size: number;
  /** Heat / glow, 0–1+ (above 1 during the pop flare). */
  bright: number;
  /** 0 = quiet surface, faint rim … 1 = hot spots everywhere, bright rim. */
  activity: number;
  /** The pop flare bursting from one hot spot, 0–1. */
  flare: number;
  /** Overall opacity multiplier. */
  opacity: number;
  /** How fast the surface churns (× its clock): slow at rest, quick on the pop. */
  speed: number;
}

/** Churn rate at rest (untied, tying, holding, finished) and at the pop flare. */
export const REST_SPEED = 0.4;
export const POP_SPEED = 2.5;

const POP_RISE = 0.15;
const POP_SETTLE = 1.4;
const POP_PEAK_SIZE = 1.35;
const POP_PEAK_BRIGHT = 1.6;


const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
function lerpState(a: FlameState, b: FlameState, k: number): FlameState {
  return {
    size: lerp(a.size, b.size, k), bright: lerp(a.bright, b.bright, k),
    activity: lerp(a.activity, b.activity, k), flare: lerp(a.flare, b.flare, k),
    opacity: lerp(a.opacity, b.opacity, k), speed: lerp(a.speed, b.speed, k),
  };
}

const KNOT_FILL = 0.5;

export interface FlameInput {
  /** How far its tie has got, 0–1 (while still being tied). */
  progress: number;
  /** Seconds since its knot tied (undefined if not knotted this run). */
  sinceKnot?: number;
  /** Seconds since the chain popped it (undefined if not). */
  sincePop?: number;
  /** Its constellation is tied (popped by the chain): it stays active. */
  finished?: boolean;
  /** How strong that is, 0–1 (1 = full blast, ~0.7 = active but calmer). */
  blaze?: number;
}

export const DEFAULT_BLAZE = 0.7;

/**
 * State for a star, through its life:
 * - tying: a quiet sun waking with `progress` (spots light, rim brightens);
 * - knotted (holding for the chain): fully active, ramping in over KNOT_FILL s;
 * - popped: one spot flares and the ball swells a little, then settles;
 * - finished (tied by the chain): active at `blaze` strength.
 */
export function flameState(f: FlameInput): FlameState {
  const p = Math.max(0, Math.min(1, f.progress));
  const tying: FlameState = { size: 1, bright: 0.55 + 0.3 * p, activity: 0.65 * p, flare: 0, opacity: 1, speed: REST_SPEED };
  const woken: FlameState = { ...tying, bright: 0.85, activity: 0.65 };
  const holding: FlameState = { size: 1, bright: 0.95, activity: 1, flare: 0, opacity: 1, speed: REST_SPEED };
  // Tied: still an active sun, just not full blast
  const k0 = Math.max(0, Math.min(1, f.blaze ?? DEFAULT_BLAZE));
  const done: FlameState = { size: 1, bright: 0.5 + 0.45 * k0, activity: 0.45 + 0.5 * k0, flare: 0, opacity: Math.min(1, 0.45 + 0.6 * k0), speed: REST_SPEED };

  const popping = f.sincePop !== undefined && f.sincePop >= 0 && f.sincePop < POP_SETTLE;
  if (!popping) {
    if (f.finished) return done;
    if (f.sinceKnot !== undefined && f.sinceKnot >= 0) {
      const k = Math.min(1, f.sinceKnot / KNOT_FILL);
      return lerpState(woken, holding, 1 - (1 - k) * (1 - k));
    }
    return tying;
  }

  // One spot flares and the ball swells, then settles back
  const t = f.sincePop!;
  const peak: FlameState = { size: POP_PEAK_SIZE, bright: POP_PEAK_BRIGHT, activity: 1, flare: 1, opacity: 1, speed: POP_SPEED };
  const settled = f.finished ? done : holding;
  if (t < POP_RISE) return lerpState(holding, peak, t / POP_RISE);
  const k = (t - POP_RISE) / (POP_SETTLE - POP_RISE);
  return lerpState(peak, settled, 1 - (1 - k) * (1 - k));
}

/**
 * Game tuning — the sim (flight, silk, run) plus the look-and-feel the
 * renderer uses. Defaults are the values tuned in the sandbox (2026-10-10);
 * the sandbox and the live game both start from these.
 */

import { DEFAULT_GRAVITY } from "./physics/gravity";
import { DEFAULT_SILK_CONFIG } from "./silk/silkRope";
import { SimTuning } from "./sim/world";

export interface LookTuning {
  /** Moth size (px) and motion. */
  mothSpan: number;
  /** Strength of the soft glow behind the moth (0 = off). */
  mothGlow: number;
  /** Constellation lines (red string): faint hint before it's tied (0 = invisible), droop. */
  lineHint: number;
  lineSag: number;
  /** Butterfly wingspan (px) and wingbeat rate (× the moth's base rhythm). */
  bflySpan: number;
  bflyBeat: number;
  beatRate: number;
  glide: number;
  /** Washi paper under the art (sandbox look); off = transparent over the starfield. */
  washi: boolean;
  /** How strongly a tied star keeps blazing after the chain (1 = full blast). */
  tiedBlaze: number;
  /** Speed warp of the background art. */
  warp: boolean;
  warpStrength: number;
  /** How long the wake lasts (seconds) at cruise. */
  wakeSeconds: number;
  /**
   * Rush: how far past cruise speed (`maxSpeed`) you are, 0 → 1 at
   * `rushSpeed`. The wake, the projection streaks, the rim's strain and the
   * camera's pull-back grow with it, steeply near the top.
   */
  rushSpeed: number;
  /** At full rush the wake lasts this many times longer. */
  wakeStretch: number;
  /** Projection streaks along the wake (the live game's speed warp), and how strong. */
  streaks: boolean;
  streakStrength: number;
  /** Camera lead: looks this many seconds ahead along your velocity, at most this fraction of the screen's height. */
  camLead: number;
  camLeadMax: number;
  /** At full rush the camera pulls back this much (0.15 = 15% more sky). */
  camZoomOut: number;
  /** Glitter shed along the wake, and how much. */
  glitter: boolean;
  glitterDensity: number;
}

export interface GameTuning extends SimTuning, LookTuning {}

export const DEFAULT_GAME_TUNING: GameTuning = {
  accel: 25,
  // Momentum pass (2026-11-26): glide 0.99 (was 0.97 everywhere; the doc's
  // option A said 0.985, nudged for "maintain"), the old drag only as a brake
  drag: 0.99,
  brakeDrag: 0.97,
  maxSpeed: 8,
  softCap: true,
  overspeedBleed: 4,
  knotKick: 2,
  knotKickCap: 2,
  knotKickSeconds: 1.5,
  swingKeep: 0.9,
  boostMaxSpeed: 16,
  boostAccel: 1.6,
  boostFalloff: 5,
  boostEnergy: 3,
  boostRegenDelay: 1.5,
  boostRegenRate: 1,
  slingBase: 2,
  slingPerTier: 6,
  slingFreeBoost: 2,
  // The orb stick turns (and brakes) at 2× accel (playtests, 2026-12-10): a 90° turn at cruise in ~0.2 s;
  // it speeds up at 0.5× (owner: it jumped gears), rest to cruise in ~0.75 s
  stickSteer: 2,
  stickAccel: 0.5,
  gravityOn: true,
  gravity: { ...DEFAULT_GRAVITY, G: 45, wellRadius: 12, edgeFade: 0.25 },
  fireworkSize: 7,
  persistent: false,
  fullnessTarget: 55,
  silk: { ...DEFAULT_SILK_CONFIG },
  mothSpan: 27,
  mothGlow: 0.8,
  lineHint: 0.05,
  lineSag: 0.08,
  bflySpan: 17,
  bflyBeat: 2.2,
  beatRate: 1,
  glide: 1,
  washi: true,
  tiedBlaze: 0.7,
  warp: true,
  warpStrength: 0.8,
  wakeSeconds: 1.8,
  rushSpeed: 24,
  wakeStretch: 1.5,
  streaks: true,
  streakStrength: 1,
  camLead: 0.3,
  camLeadMax: 0.1,
  camZoomOut: 0.15,
  glitter: true,
  glitterDensity: 1,
};

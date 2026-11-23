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
  /** How long the wake lasts (seconds). */
  wakeSeconds: number;
  /** Glitter shed along the wake, and how much. */
  glitter: boolean;
  glitterDensity: number;
}

export interface GameTuning extends SimTuning, LookTuning {}

export const DEFAULT_GAME_TUNING: GameTuning = {
  accel: 25,
  drag: 0.97,
  maxSpeed: 8,
  boostMaxSpeed: 16,
  boostAccel: 1.6,
  boostFalloff: 5,
  boostEnergy: 3,
  boostRegenDelay: 1.5,
  boostRegenRate: 1,
  slingBase: 2,
  slingPerTier: 6,
  slingFreeBoost: 2,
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
  glitter: true,
  glitterDensity: 1,
};

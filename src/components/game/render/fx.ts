/**
 * Visual state that follows the sim but isn't the game: the moth's and
 * butterfly's flight animation, her fire and embers, the wake, the glitter
 * trail, and each star's flame clock. Stepped alongside the world on the same
 * fixed timestep.
 */

import { MothAnimator, createMothAnimator, stepMothAnimator } from "../fx/mothAnimator";
import { EmberSystem, createEmbers, stepEmbers } from "../fx/embers";
import { GlitterSystem, createGlitter, stepGlitter } from "../fx/glitter";
import { WakeState, createWake, pushWake, speedFactor } from "../fx/wake";
import { Vec } from "../silk/silkRope";
import { CALM_EMIT, calm } from "../calm";
import { energyGauge } from "../sim/flight";
import { World } from "../sim/world";
import { GameTuning } from "../tuning";

export interface FxState {
  mothAnim: MothAnimator;
  /** The butterfly's own animator, and where she was last step (for her velocity). */
  bflyAnim: MothAnimator;
  bflyPrev: Vec;
  /** Fire butterfly: how hard she's burning (0 calm … 2 firing run) + her embers. */
  bflyFire: number;
  embers: EmberSystem;
  glitter: GlitterSystem;
  wake: WakeState;
  /** Per-star flame clocks (advance at each flame's own speed) + last sim time seen. */
  flameClock: number[];
  flameLastT: number;
}

export function createFx(): FxState {
  return {
    mothAnim: createMothAnimator(),
    bflyAnim: createMothAnimator(),
    bflyPrev: { x: 0, y: 0 },
    bflyFire: 1,
    embers: createEmbers(),
    glitter: createGlitter(),
    wake: createWake(),
    flameClock: [],
    flameLastT: 0,
  };
}

/**
 * One fixed step of the visuals, after `stepWorld`. `thrusting` = the player
 * is pushing a direction; `pxPerUnit` = current zoom (ember spread is sized
 * to the butterfly on screen).
 */
export function stepFx(fx: FxState, w: World, thrusting: boolean, t: GameTuning, dt: number, pxPerUnit: number) {
  const f = w.flight;

  // Moth flight animation (wingbeat, glide, heading, bank, tail lag)
  stepMothAnimator(fx.mothAnim, dt, {
    vx: f.vel.x, vy: f.vel.y,
    thrusting, boosting: f.boosting,
    speed01: Math.min(1, Math.hypot(f.vel.x, f.vel.y) / t.boostMaxSpeed),
  }, { beatRate: t.beatRate, glide: t.glide });

  // Butterfly animation: flutter while following / flying, bask with slow
  // open-and-close while perched on her anchor star (facing out), strong
  // beats on the firing run
  const silk = w.silk;
  const b = silk.butterfly;
  const bvx = (b.x - fx.bflyPrev.x) / dt, bvy = (b.y - fx.bflyPrev.y) / dt;
  fx.bflyPrev = { x: b.x, y: b.y };
  const bsp = Math.hypot(bvx, bvy);
  const perched = silk.phase === "anchored";
  const perchStar = perched ? w.stars[silk.pinStar] ?? null : null;
  stepMothAnimator(fx.bflyAnim, dt, {
    vx: bvx, vy: bvy,
    thrusting: bsp > 0.5,
    boosting: silk.phase === "firing" || silk.phase === "flying" || silk.phase === "fetch",
    speed01: Math.min(1, bsp / 25),
    perched,
    face: perchStar ? Math.atan2(silk.anchor.y - perchStar.y, silk.anchor.x - perchStar.x) : undefined,
  }, { beatRate: t.bflyBeat, glide: 0.4 });

  // Fire: calm while perched, bright on the firing run; embers + smoke
  const firing = silk.phase === "firing";
  fx.bflyFire += ((firing ? 2 : perched ? 0.45 : 1) - fx.bflyFire) * (1 - Math.exp(-dt / 0.3));
  const emit = calm() ? CALM_EMIT : 1;
  stepEmbers(fx.embers, dt,
    { x: b.x, y: b.y, vx: bvx, vy: bvy, radius: (t.bflySpan / pxPerUnit) * 0.35 },
    (3 + bsp * 0.5 + (firing ? 45 : 0) + (perched ? 0 : 2)) * emit,
    (1 + (firing ? 6 : 0)) * emit);

  // Wake: 0.01 at rest → 1 at thruster top speed
  const sp = Math.hypot(f.vel.x, f.vel.y);
  pushWake(fx.wake, f.moth.x, f.moth.y, f.vel.x, f.vel.y, speedFactor(sp, t.boostMaxSpeed), w.time, t.wakeSeconds);
  // The trail is also the fuel gauge (free boost after a slingshot counts as full)
  stepGlitter(fx.glitter, dt,
    { x: f.moth.x, y: f.moth.y, vx: f.vel.x, vy: f.vel.y, speed01: speedFactor(sp, t.boostMaxSpeed) },
    t.glitter ? t.glitterDensity * emit : 0, t.wakeSeconds, energyGauge(f, t, w.time));
}

/** Teleport (new sky, respawn): the butterfly's velocity and the wake shouldn't streak across. */
export function resetFxAt(fx: FxState, at: Vec) {
  fx.bflyPrev = { ...at };
  fx.wake = createWake();
  fx.glitter = createGlitter();
  fx.embers = createEmbers();
}

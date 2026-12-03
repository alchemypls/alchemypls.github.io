/**
 * How bright each sight (a nebula or Messier object C.O-R.I knows) is drawn,
 * 0–1: the Index's "dim until found" (Index step 2, owner 2026-11-26). In
 * play, sights not yet in the survey log are drawn dim; logging one brings it
 * up over a moment. On the site everything shows in full.
 *
 * One shared uniform object per sight id, so each patch's material reads it
 * without re-rendering; SkyPlay eases them every frame (`stepSightLevels`).
 */

/** Brightness of a sight not yet logged, in play. */
export const SIGHT_DIM = 0.3;

const levels = new Map<string, { value: number }>();

/** The uniform for sight `id` (created at full brightness). */
export function sightLevel(id: string): { value: number } {
  let u = levels.get(id);
  if (!u) levels.set(id, (u = { value: 1 }));
  return u;
}

/** Ease every registered sight toward `target(id)`: dims in about 0.6 s, brightens in about 1.2 s (the reveal). */
export function stepSightLevels(target: (id: string) => number, dt: number) {
  for (const [id, u] of levels) {
    const t = target(id);
    const tau = t > u.value ? 1.2 : 0.6;
    u.value += (t - u.value) * (1 - Math.exp(-Math.min(0.1, dt) / tau));
  }
}

/** A number that changes whenever any sight's brightness does (for SkyCache: bake again). */
export function sightLevelsKey(): number {
  let k = 0, i = 1;
  for (const u of levels.values()) k += Math.round(u.value * 255) * i++;
  return k;
}

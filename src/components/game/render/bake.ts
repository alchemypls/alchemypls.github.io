import * as THREE from "three";

/**
 * Bake a layer into its render target once its shader has compiled, without
 * blocking the page: three's compileAsync compiles in parallel
 * (KHR_parallel_shader_compile), where a plain first render waits on the
 * driver. Measured 2026-12-09 (owner: the bumper stuck while the tesseract
 * built): the sky's bakes held the main thread ~2.6 s at load, the nebulae's
 * alone 1.85 s.
 *
 * Returns a cancel (an effect's cleanup): before the bake it drops it, after
 * it does nothing. `release` frees the bake's scene (its geometry, material)
 * either way, once the compile has settled. `bakesPending()`: bakes not yet drawn, so the sky doesn't count
 * as ready (SkyPlay) until they have.
 */
const pending = new Set<object>();

export const bakesPending = () => pending.size;

export function bakeAsync(
  gl: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera, target: THREE.WebGLRenderTarget, release: () => void,
): () => void {
  const token = {};
  pending.add(token);
  let cancelled = false;
  const settle = () => {
    // Freed only once three is done with it: disposing a material it's still polling breaks its check
    // A render that throws still puts the target back and clears the bake (Codex's audit)
    const prev = gl.getRenderTarget();
    try {
      if (!cancelled && pending.has(token)) {
        gl.setRenderTarget(target);
        gl.render(scene, cam);
      }
    } finally {
      gl.setRenderTarget(prev);
      pending.delete(token);
      release();
    }
  };
  // Compiled for its target: three's program differs by where it draws (colour space, tone
  // mapping), so one compiled for the screen would compile again, blocking, at the bake.
  // A failed compile still draws (three logs the shader error), as the sync bake did
  const prev = gl.getRenderTarget();
  let compiled: Promise<unknown>;
  try {
    gl.setRenderTarget(target);
    compiled = gl.compileAsync(scene, cam);
  } catch (e) {
    compiled = Promise.reject(e);
  } finally {
    gl.setRenderTarget(prev);
  }
  compiled.then(settle, settle);
  // Cancelled (unmounted, or baked again after a context loss): no bake, freed when it settles
  return () => {
    cancelled = true;
    pending.delete(token);
  };
}

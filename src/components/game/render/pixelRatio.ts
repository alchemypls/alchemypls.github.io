/**
 * How many device pixels per CSS px the game renders at.
 *
 * On a HiDPI screen (devicePixelRatio 2) every full-screen layer costs 4× the
 * pixels, and on integrated GPUs fill rate is the bottleneck (measured on Intel
 * UHD at 2×: 17 fps uncapped, 40 fps with these caps, ~58 fps at 1×). So each
 * kind of layer is capped:
 * - the 3D sky (soft haze, clouds, point stars) loses little below 2×;
 * - the game layers (strings, silk, text, flames) are crisper, capped higher.
 */
export const SKY_MAX_DPR = 1;
export const GAME_MAX_DPR = 1.5;

/** Pixel ratio for the game's 2D / WebGL overlay canvases. */
export function gameDpr(): number {
  return Math.min(typeof window === "undefined" ? 1 : window.devicePixelRatio || 1, GAME_MAX_DPR);
}

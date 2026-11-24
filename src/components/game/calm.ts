/**
 * Calm (reduced motion) for the game's cosmetic fx (Effects): fireworks
 * appear open with a fade, the art's warp is off, glitter and embers are a
 * quarter. Flight, the camera, silk physics, star flames and the characters
 * never change. One cached media query, read live every frame.
 */
let mq: MediaQueryList | null = null;

export function calm(): boolean {
  if (typeof window === "undefined") return false;
  mq ??= window.matchMedia("(prefers-reduced-motion: reduce)");
  return mq.matches;
}

/** Glitter and embers emit this much in calm. */
export const CALM_EMIT = 0.25;
/** Fireworks fade in this long (s) in calm, already open. */
export const CALM_FADE = 0.3;

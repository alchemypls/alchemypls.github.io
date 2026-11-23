/**
 * UI motion tokens for framer-motion: the same numbers as globals.css
 * (--duration-*, --ease-*). Crisp UI, slow sky; exits use EASE.exit one
 * duration step faster than their entrance.
 */

/** True when the visitor asked for reduced motion (calm). Safe on the server. */
export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Scroll behavior for scrollTo / scrollIntoView: instant when calm. */
export function scrollBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? "auto" : "smooth";
}

/** Durations in seconds. */
export const DUR = {
  fast: 0.15,
  base: 0.2,
  enter: 0.3,
  slow: 0.5,
  scene: 1,
} as const;

/** Cubic-bezier easings. */
export const EASE = {
  /** Moves and leader lines. */
  standard: [0.4, 0, 0.2, 1],
  /** Arrivals and hover. */
  enter: [0, 0, 0.2, 1],
  /** Leaving. */
  exit: [0.4, 0, 1, 1],
} as const satisfies Record<string, readonly [number, number, number, number]>;

"use client";

import { useEffect, useState, type RefObject } from "react";
import { prefersReducedMotion } from "./motion";
import { PULSE_SPEED, rectDistance } from "./projection";

/**
 * The pulse rewrites the page in place (Projection): a window keeps its
 * place and turns into the new content when the ring from the orb reaches
 * it, nearest first, with one soft flicker. Returns the value this window
 * shows; `ref` is the window (or, while it has none, `fallback`).
 * Calm: at once, with a plain fade.
 */
export function useRewrite<T>(value: T, ref: RefObject<HTMLElement | null>, fallback?: RefObject<HTMLElement | null>): T {
  const [shown, setShown] = useState(value);

  useEffect(() => {
    if (Object.is(value, shown)) return;
    const el = ref.current ?? fallback?.current ?? null;
    const calm = prefersReducedMotion();
    const delay = calm || !el ? 0 : rectDistance(el.getBoundingClientRect()) / PULSE_SPEED;
    const t = window.setTimeout(() => {
      setShown(value);
      const now = ref.current;
      now?.animate(
        calm
          ? [{ opacity: 0 }, { opacity: 1 }]
          : [{ opacity: 0.12 }, { opacity: 0.7, offset: 0.35 }, { opacity: 0.5, offset: 0.5 }, { opacity: 1 }],
        { duration: calm ? 200 : 320, easing: "ease-out" },
      );
    }, delay);
    return () => clearTimeout(t);
  }, [value, shown, ref, fallback]);

  return shown;
}

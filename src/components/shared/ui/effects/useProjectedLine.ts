"use client";

import { useEffect, type RefObject } from "react";
import { onPulse, onProjection, orbCenter, PULSE_SPEED } from "@/components/shared/lib/projection";

/**
 * The projection on a line or a mark (Projection): leaders, the rail's line,
 * dots and stems, the info readout's rule, Cori's pointers. They have no
 * surface for rings, so they get the rest: the shimmer by distance from the
 * orb (`data-far` → the .proj-line filters) and the pulse lighting them as the
 * ring reaches them (`data-lit` for a moment). Pair with the `proj-line` class.
 */
export function useProjectedLine(ref: RefObject<Element | null>, on = true) {
  useEffect(() => {
    if (!on) return;
    const el = ref.current;
    if (!el) return;
    const timers: number[] = [];
    const centre = () => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, r };
    };
    const measure = () => {
      const c = centre(), o = orbCenter();
      const span = Math.hypot(window.innerWidth, window.innerHeight) || 1;
      const d = Math.hypot(c.x - o.x, c.y - o.y);
      el.setAttribute("data-far", d < span * 0.3 ? "0" : d < span * 0.65 ? "1" : "2");
    };
    const light = () => {
      const { r } = centre(), o = orbCenter();
      if (!r.width && !r.height) return;
      // The ring reaches its nearest point first
      const d = Math.hypot(o.x - Math.min(Math.max(o.x, r.left), r.right), o.y - Math.min(Math.max(o.y, r.top), r.bottom));
      timers.push(window.setTimeout(() => {
        el.setAttribute("data-lit", "");
        timers.push(window.setTimeout(() => el.removeAttribute("data-lit"), 320));
      }, d / PULSE_SPEED));
    };
    measure();
    const offMove = onProjection(measure);
    const offPulse = onPulse(light);
    window.addEventListener("resize", measure);
    return () => {
      offMove();
      offPulse();
      window.removeEventListener("resize", measure);
      timers.forEach(clearTimeout);
      el.removeAttribute("data-lit");
    };
  }, [ref, on]);
}

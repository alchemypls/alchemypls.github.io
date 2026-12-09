"use client";

import { useEffect, type RefObject } from "react";
import { onPulse, onProjection, orbCenter, PULSE_SPEED } from "@/components/shared/lib/projection";
import { prefersReducedMotion } from "@/components/shared/lib/motion";
import { flickerKeyframes, pickFlicker } from "@/components/shared/lib/flicker";
import { crackLine, healHost } from "./debris";

/** How many line dropouts crack (the rest flicker); the same share as surfaces. */
const CRACK_SHARE = 0.75;

/**
 * The projection on a line or a mark (Projection): leaders, the rail's line,
 * dots and stems, the info readout's rule, C.O.R's pointers. They have no
 * surface for rings, so they get the rest: the shimmer by distance from the
 * orb (`data-far` → the .proj-line filters) and the pulse lighting them as the
 * ring reaches them (`data-lit` for a moment). Now and then one drops out:
 * mostly it cracks and spills code until the pulse rebuilds it (./debris),
 * otherwise it flickers. Pair with the `proj-line` class.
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
    // Dropouts: every 8–24 s (sooner far from the orb; lines are many)
    let drop = 0;
    const dropout = () => {
      if (prefersReducedMotion() || document.hidden) return;
      const r = el.getBoundingClientRect();
      if (!r.width && !r.height) return;
      if (Math.random() < CRACK_SHARE && crackLine(el)) return;
      const visible = (el as HTMLElement).checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true;
      if (!visible) return; // a hidden pointer mustn't flicker into view
      const { kind, dur } = pickFlicker();
      el.animate(flickerKeyframes(kind, false), { duration: dur });
    };
    const schedule = () => {
      const far = Number(el.getAttribute("data-far") ?? 1);
      drop = window.setTimeout(() => {
        dropout();
        schedule();
      }, (8000 + Math.random() * 16000) / (1 + far * 0.3));
    };
    schedule();

    measure();
    const offMove = onProjection(measure);
    const offPulse = onPulse(light);
    window.addEventListener("resize", measure);
    return () => {
      offMove();
      offPulse();
      window.removeEventListener("resize", measure);
      timers.forEach(clearTimeout);
      clearTimeout(drop);
      healHost(el);
      el.removeAttribute("data-lit");
    };
  }, [ref, on]);
}

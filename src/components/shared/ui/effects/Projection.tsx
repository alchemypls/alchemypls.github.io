"use client";

import { useEffect, useRef } from "react";
import { onProjection, orbCenter, pulse, SHIMMER_SCALE, startProjectionClock } from "@/components/shared/lib/projection";
import { prefersReducedMotion } from "@/components/shared/lib/motion";

/**
 * The projection on one surface (Projection), from the orb: fine scanline
 * rings across it, its line shimmering more the farther it is from the orb,
 * the pulse lighting the line and the ticks as the ring passes, and now and
 * then one side or one corner tick dropping out. Text is never touched.
 *
 * Drop it inside a `relative isolate` element (Frame, Button, the orb ring);
 * it measures its parent against the orb (--ox / --oy) and flickers the
 * parent's own border sides and [data-tick] corners.
 */
export function Projection({ surface = true, dropouts = true }: { surface?: boolean; dropouts?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const host = ref.current?.parentElement;
    if (!host) return;
    let farness = 1, raf = 0;

    const measure = () => {
      raf = 0;
      const r = host.getBoundingClientRect(), o = orbCenter();
      host.style.setProperty("--ox", `${(o.x - r.left).toFixed(1)}px`);
      host.style.setProperty("--oy", `${(o.y - r.top).toFixed(1)}px`);
      const d = Math.hypot(o.x - (r.left + r.width / 2), o.y - (r.top + r.height / 2));
      const span = Math.hypot(window.innerWidth, window.innerHeight) || 1;
      host.dataset.far = d < span * 0.3 ? "0" : d < span * 0.65 ? "1" : "2";
      farness = 0.7 + Math.min(1, d / span) * 0.9; // 0.7 by the orb … 1.6 across the screen
    };
    const later = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    measure();
    const ro = new ResizeObserver(later);
    ro.observe(host);
    const off = onProjection(measure);
    window.addEventListener("resize", later);

    // Dropouts: every 5–18 s (sooner far from the orb) a side or a corner
    // tick flickers out for 0.4–1 s and comes back
    const timers: number[] = [];
    let flick = 0;
    const SIDES = ["Top", "Right", "Bottom", "Left"] as const;
    const dropout = () => {
      if (prefersReducedMotion() || document.hidden) return;
      const ticks = Array.from(host.querySelectorAll<HTMLElement>(":scope > [data-tick]"));
      const hasLine = getComputedStyle(host).borderTopWidth !== "0px";
      const sides = hasLine ? SIDES : [];
      const n = sides.length + ticks.length;
      if (!n) return;
      const k = Math.floor(Math.random() * n), back = 380 + Math.random() * 700;
      if (k < sides.length) {
        const prop = `border${sides[k]}Color` as const;
        for (const [at, v] of [[0, "transparent"], [60, ""], [120, "transparent"], [back, ""]] as const)
          timers.push(window.setTimeout(() => (host.style[prop] = v), at));
      } else {
        ticks[k - sides.length].animate(
          [{ opacity: 1 }, { opacity: 0, offset: 0.06 }, { opacity: 1, offset: 0.12 }, { opacity: 0, offset: 0.22 }, { opacity: 0, offset: 0.8 }, { opacity: 1 }],
          { duration: back * 1.4 },
        );
      }
    };
    const schedule = () => {
      flick = window.setTimeout(() => {
        timers.length = 0;
        dropout();
        schedule();
      }, (5000 + Math.random() * 13000) / farness);
    };
    if (dropouts) schedule();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      off();
      window.removeEventListener("resize", later);
      clearTimeout(flick);
      timers.forEach(clearTimeout);
      for (const s of SIDES) host.style[`border${s}Color`] = "";
    };
  }, [dropouts]);

  return (
    <>
      {surface && <span aria-hidden="true" className="projection-scan pointer-events-none absolute inset-0 -z-10 rounded-[inherit]" />}
      <span aria-hidden="true" className="projection-edge pointer-events-none absolute inset-0 -z-10 rounded-[inherit]" />
      <span ref={ref} aria-hidden="true" className="projection-lit pointer-events-none absolute -inset-px z-20 rounded-[inherit]" />
    </>
  );
}

/**
 * Once per page: the shimmer's noise filters and the projection's clock
 * (drift + the timed pulse). Appearing is an update too: it sends a pulse.
 */
export function ProjectionDefs() {
  useEffect(() => {
    const stop = startProjectionClock();
    const t = window.setTimeout(pulse, 300);
    return () => {
      stop();
      clearTimeout(t);
    };
  }, []);
  return (
    <svg id="proj-shimmer-defs" aria-hidden="true" width="0" height="0" className="absolute size-0 overflow-hidden">
      {SHIMMER_SCALE.map((scale, i) => (
        <filter key={i} id={`proj-shimmer-${i}`} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves={2} seed={3} result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale={scale * 2} xChannelSelector="R" yChannelSelector="G" />
        </filter>
      ))}
    </svg>
  );
}

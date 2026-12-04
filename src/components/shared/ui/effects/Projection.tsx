"use client";

import { useEffect, useRef } from "react";
import { onProjection, orbCenter, pulse, SHIMMER_SCALE, startProjectionClock } from "@/components/shared/lib/projection";
import { prefersReducedMotion } from "@/components/shared/lib/motion";
import { flickerAt, flickerKeyframes, pickFlicker } from "@/components/shared/lib/flicker";
import { crackMark, crackSide, healHost } from "./debris";

/**
 * The projection on one surface (Projection), from the orb: fine scanline
 * rings across it, its line shimmering more the farther it is from the orb,
 * the pulse lighting the line and the ticks as the ring passes, and now and
 * then one side or one corner tick dropping out. Text is never touched.
 *
 * Drop it inside a `relative isolate` element (Frame, Button, the orb ring);
 * it measures its parent against the orb (--ox / --oy) and flickers the
 * parent's own border sides, [data-tick] corners and [data-flicker] marks.
 */
/** How many dropouts crack (the rest flicker). */
const CRACK_SHARE = 0.75;

export function Projection({ surface = true, dropouts = true, edge = true }: {
  surface?: boolean;
  dropouts?: boolean;
  /** The shimmering copy of the host's line; off for a host without one (the rail's moons). */
  edge?: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const host = ref.current?.parentElement;
    if (!host) return;
    let farness = 1, raf = 0, hasLine = false;

    const measure = () => {
      raf = 0;
      const r = host.getBoundingClientRect(), o = orbCenter();
      host.style.setProperty("--ox", `${(o.x - r.left).toFixed(1)}px`);
      host.style.setProperty("--oy", `${(o.y - r.top).toFixed(1)}px`);
      const d = Math.hypot(o.x - (r.left + r.width / 2), o.y - (r.top + r.height / 2));
      const span = Math.hypot(window.innerWidth, window.innerHeight) || 1;
      host.dataset.far = d < span * 0.3 ? "0" : d < span * 0.65 ? "1" : "2";
      farness = 0.7 + Math.min(1, d / span) * 0.9; // 0.7 by the orb … 1.6 across the screen
      // Read here, with the layout this pass already forced, not in each dropout
      hasLine = getComputedStyle(host).borderTopWidth !== "0px";
    };
    const later = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    measure();
    const ro = new ResizeObserver(later);
    ro.observe(host);
    const off = onProjection(measure);
    window.addEventListener("resize", later);

    // Dropouts: every 10–36 s (sooner far from the orb) a side or a corner
    // tick loses the signal. Now and then it cracks (about once a minute
    // across the page: shared/lib/projection's crack budget): its code spills
    // out and a pulse rebuilds it (./debris). Otherwise it flickers (shared/lib/flicker: a quick stutter,
    // a waver, or a fade to nothing that flicks back on).
    let anim = 0, flick = 0;
    const SIDES = ["Top", "Right", "Bottom", "Left"] as const;
    const dropout = () => {
      if (prefersReducedMotion() || document.hidden) return;
      // Hidden (the shell fades out for play): nothing to drop out
      if (!(host.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true)) return;
      const ticks = Array.from(host.querySelectorAll<HTMLElement>(":scope > [data-tick], :scope > [data-flicker]"));
      const sides = hasLine ? SIDES : [];
      const n = sides.length + ticks.length;
      if (!n) return;
      const k = Math.floor(Math.random() * n);
      if (Math.random() < CRACK_SHARE) {
        const cracked = k < sides.length ? crackSide(host, sides[k]) : crackMark(host, ticks[k - sides.length]);
        if (cracked) return;
      }
      const { kind, dur } = pickFlicker();
      if (k < sides.length) {
        // A side: its colour fades with the curve (the shimmer copy inherits it)
        const prop = `border${sides[k]}Color` as const;
        const base = getComputedStyle(host)[prop];
        const t0 = performance.now();
        cancelAnimationFrame(anim);
        const step = () => {
          const t = (performance.now() - t0) / dur;
          if (t >= 1) {
            host.style[prop] = "";
            return;
          }
          const { a } = flickerAt(kind, t);
          host.style[prop] = `color-mix(in srgb, ${base} ${(a * 100).toFixed(0)}%, transparent)`;
          anim = requestAnimationFrame(step);
        };
        anim = requestAnimationFrame(step);
      } else {
        // A tick: the curve, jumps included
        ticks[k - sides.length].animate(flickerKeyframes(kind), { duration: dur });
      }
    };
    const schedule = () => {
      flick = window.setTimeout(() => {
        dropout();
        schedule();
      }, (10000 + Math.random() * 26000) / farness);
    };
    if (dropouts) schedule();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      off();
      window.removeEventListener("resize", later);
      clearTimeout(flick);
      cancelAnimationFrame(anim);
      healHost(host);
      for (const s of SIDES) host.style[`border${s}Color`] = "";
    };
  }, [dropouts]);

  return (
    <>
      {surface && <span aria-hidden="true" className="projection-scan pointer-events-none absolute inset-0 -z-10 rounded-[inherit]" />}
      {edge && <span aria-hidden="true" className="projection-edge pointer-events-none absolute inset-0 -z-10 rounded-[inherit]" />}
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

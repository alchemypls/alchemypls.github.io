"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { DUR, prefersReducedMotion } from "@/components/shared/lib/motion";
import { useProjectedLine } from "@/components/shared/ui/effects/useProjectedLine";

export interface Pt {
  x: number;
  y: number;
}

/**
 * A leader line's path from a to b (screen px): one 45° elbow. The diagonal
 * leaves a; the rest runs straight (horizontal when the run is wider than it
 * is tall, else vertical) into b.
 */
export function leaderPath(a: Pt, b: Pt): string {
  const dx = b.x - a.x, dy = b.y - a.y;
  const adx = Math.abs(dx), ady = Math.abs(dy);
  const sx = Math.sign(dx) || 1, sy = Math.sign(dy) || 1;
  const d = Math.min(adx, ady);
  const elbow = { x: a.x + sx * d, y: a.y + sy * d };
  return `M${a.x.toFixed(1)},${a.y.toFixed(1)} L${elbow.x.toFixed(1)},${elbow.y.toFixed(1)} L${b.x.toFixed(1)},${b.y.toFixed(1)}`;
}

/** Where a line meets a box: the middle of the side facing `toward`. */
export function anchorOn(r: DOMRect, toward: Pt): Pt {
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const dx = toward.x - cx, dy = toward.y - cy;
  if (Math.abs(dx) / Math.max(1, r.width) >= Math.abs(dy) / Math.max(1, r.height)) {
    return { x: dx > 0 ? r.right : r.left, y: cy };
  }
  return { x: cx, y: dy > 0 ? r.bottom : r.top };
}

/**
 * Leader line between two elements (Containers): 1px, one 45° elbow, signal —
 * gold when it starts at a selection. Measured with getBoundingClientRect and
 * kept right by a ResizeObserver; draws in over DUR.enter (calm: whole).
 * Renders a fixed, full-screen SVG that never takes pointer events.
 */
export function Leader({
  from,
  to,
  tone = "signal",
  className,
}: {
  from: RefObject<Element | null>;
  to: RefObject<Element | null>;
  tone?: "signal" | "gold";
  className?: string;
}) {
  const [d, setD] = useState("");
  const pathRef = useRef<SVGPathElement>(null);
  useProjectedLine(pathRef, !!d);

  useEffect(() => {
    let raf = 0;
    const measure = () => {
      const fa = from.current, ta = to.current;
      if (!fa || !ta) return setD("");
      const fr = fa.getBoundingClientRect(), tr = ta.getBoundingClientRect();
      const tc = { x: tr.left + tr.width / 2, y: tr.top + tr.height / 2 };
      const a = anchorOn(fr, tc);
      const b = anchorOn(tr, a);
      setD(leaderPath(a, b));
    };
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };
    schedule();
    const ro = new ResizeObserver(schedule);
    if (from.current) ro.observe(from.current);
    if (to.current) ro.observe(to.current);
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    // Anchors that animate into place: keep measuring through a scene's length
    const until = performance.now() + DUR.scene * 1000;
    const follow = () => {
      measure();
      if (performance.now() < until) raf = requestAnimationFrame(follow);
    };
    raf = requestAnimationFrame(follow);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
    };
  }, [from, to]);

  // Draw in once per new line (calm: drawn whole)
  const drawnFor = useRef("");
  useEffect(() => {
    const p = pathRef.current;
    if (!p || !d || drawnFor.current) return;
    drawnFor.current = d;
    if (prefersReducedMotion()) return;
    p.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
      duration: DUR.enter * 1000,
      easing: "cubic-bezier(0.4, 0, 0.2, 1)",
    });
  }, [d]);

  if (!d) return null;
  return (
    <svg aria-hidden="true" className={`projected pointer-events-none fixed inset-0 z-50 size-full overflow-visible ${className ?? ""}`}>
      <path
        ref={pathRef}
        className="proj-line"
        d={d}
        pathLength={1}
        strokeDasharray="1"
        fill="none"
        strokeWidth={1}
        style={{ stroke: tone === "gold" ? "var(--color-gold)" : "var(--color-signal)" }}
      />
    </svg>
  );
}

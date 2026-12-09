"use client";

import { useEffect, useRef } from "react";
import { petalPath } from "@/components/game/fireworks/drawFirework";
import { DUR, EASE, prefersReducedMotion } from "@/components/shared/lib/motion";

/**
 * The press burst (Effects): C.O.R's mini paper firework on every press.
 * Eight petals open from the press point inside the pressed object, radius
 * 0 → 60% of its short side, opacity .7 → 0 over DUR.slow with EASE.exit,
 * in the object's --glow-color (or alternating through `colors`).
 * Calm (reduced motion): the object's rim flashes instead, for DUR.base.
 *
 * Drop it inside any `relative` pressable element; it listens on its parent
 * (pointerdown, and Enter / Space at the centre). One per object; a new press
 * restarts it. It never takes pointer events.
 */
export function PressBurst({ colors }: { colors?: string[] }) {
  const clipRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const flashRef = useRef<HTMLSpanElement>(null);
  const colorsRef = useRef(colors);
  useEffect(() => {
    colorsRef.current = colors;
  });

  useEffect(() => {
    const canvas = canvasRef.current, flash = flashRef.current;
    // The pressed object is the element this burst was dropped into
    const host = clipRef.current?.parentElement;
    if (!canvas || !flash || !host) return;
    let raf = 0, count = 0;

    const burst = (px: number, py: number) => {
      const color = colorsRef.current?.length
        ? colorsRef.current[count++ % colorsRef.current.length]
        : getComputedStyle(host).getPropertyValue("--glow-color").trim() || "#3dbdb4";

      if (prefersReducedMotion()) {
        flash.style.borderColor = color;
        flash.animate([{ opacity: 1 }, { opacity: 0 }], { duration: DUR.base * 1000, easing: "linear" });
        return;
      }

      const w = host.clientWidth, h = host.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const maxR = 0.6 * Math.min(w, h);
      const [x1, y1, x2, y2] = EASE.exit;
      const ease = cubicBezier(x1, y1, x2, y2);
      const start = performance.now();
      cancelAnimationFrame(raf);

      const frame = (now: number) => {
        const t = Math.min(1, (now - start) / (DUR.slow * 1000));
        const k = ease(t);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        const r = Math.max(1, maxR * (0.15 + 0.85 * k));
        ctx.globalAlpha = 0.7 * (1 - k);
        ctx.fillStyle = color;
        for (let i = 0; i < 8; i++) {
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate((i / 8) * Math.PI * 2 - Math.PI / 2);
          ctx.beginPath();
          petalPath(ctx, r * 0.3, r, r * 0.42);
          ctx.fill();
          ctx.restore();
        }
        if (t < 1) raf = requestAnimationFrame(frame);
        else ctx.clearRect(0, 0, w, h);
      };
      raf = requestAnimationFrame(frame);
    };

    const onPointer = (e: PointerEvent) => {
      if (e.button !== 0 || (host as HTMLButtonElement).disabled) return;
      const b = host.getBoundingClientRect();
      burst(e.clientX - b.left, e.clientY - b.top);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== "Enter" && e.key !== " ") || e.repeat || (host as HTMLButtonElement).disabled) return;
      burst(host.clientWidth / 2, host.clientHeight / 2);
    };
    host.addEventListener("pointerdown", onPointer);
    host.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(raf);
      host.removeEventListener("pointerdown", onPointer);
      host.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    // Clipped to the pressed object; never takes pointer events
    <span ref={clipRef} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <canvas ref={canvasRef} className="absolute inset-0 size-full" />
      <span ref={flashRef} className="absolute inset-0 border opacity-0" />
    </span>
  );
}

/** A cubic-bezier easing function (x1, y1, x2, y2), like CSS's. */
function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const bx = (t: number) => 3 * x1 * t * (1 - t) ** 2 + 3 * x2 * t * t * (1 - t) + t ** 3;
  const by = (t: number) => 3 * y1 * t * (1 - t) ** 2 + 3 * y2 * t * t * (1 - t) + t ** 3;
  return (x: number) => {
    let lo = 0, hi = 1;
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2;
      if (bx(mid) < x) lo = mid; else hi = mid;
    }
    return by((lo + hi) / 2);
  };
}

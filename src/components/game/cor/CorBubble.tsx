"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { TYPE_RATE } from "./director";
import { corAnchor, useCorStore } from "./store";
import type { CorMood } from "./types";
import { DUR, EASE } from "@/components/shared/lib/motion";
import { Plate } from "@/components/shared/ui/containers/Frame";
import { anchorOn, leaderPath } from "@/components/shared/ui/Leader";
import { useProjectedLine } from "@/components/shared/ui/effects/useProjectedLine";

/**
 * C.O.R's speech bubble: rides beside the butterfly, types its line out,
 * and — when the line points at something — shows a marker on it, or an arrow
 * at the screen edge if it's off screen.
 *
 * Position is driven by its own animation loop from `corAnchor` (written by
 * the game each frame), so following the butterfly costs no React renders.
 */

/** Mood colors her live dot, line, glow and pointers (Color: C.O.R's moods). */
const MOOD_ACCENT: Record<CorMood, string> = {
  neutral: "var(--color-signal)",
  happy: "var(--color-gold)",
  curious: "var(--color-flame)",
  alert: "var(--color-ember)",
};
/** Her eyebrow takes the mood too, except alert: ember fails as small text at 90%, so it stays cream. */
const MOOD_EYEBROW: Record<CorMood, string> = { ...MOOD_ACCENT, alert: "var(--color-text)" };
/** `color` at `pct`% opacity (works for CSS variables, unlike hex-alpha suffixes). */
const mix = (color: string, pct: number) => `color-mix(in oklab, ${color} ${pct}%, transparent)`;

/** Bubble sits this far (px) up-and-beside the butterfly. */
const OFFSET = 26;
/** Keep the bubble / arrow this far from the screen edges. */
const MARGIN = 14;
const ARROW_INSET = 34;

export default function CorBubble() {
  const line = useCorStore((s) => s.line);
  const boxRef = useRef<HTMLDivElement>(null);
  const markRef = useRef<HTMLDivElement>(null);
  const arrowRef = useRef<HTMLDivElement>(null);
  const leaderRef = useRef<SVGPathElement>(null);
  // Her leader and pointers are projected lines: shimmer, lit by the pulse
  useProjectedLine(leaderRef);
  useProjectedLine(markRef);
  useProjectedLine(arrowRef);
  // Typewriter: the count belongs to one line, so a new line starts at 0
  const [progress, setProgress] = useState<{ line: typeof line; n: number }>({ line, n: 0 });
  const typed = progress.line === line ? progress.n : 0;

  useEffect(() => {
    if (!line) return;
    const start = performance.now();
    let last = -1;
    const id = window.setInterval(() => {
      const n = Math.min(line.text.length, Math.floor(((performance.now() - start) / 1000) * TYPE_RATE));
      if (n === last) return; // re-render only when another letter shows
      last = n;
      setProgress({ line, n });
      if (n >= line.text.length) window.clearInterval(id);
    }, 1000 / 60);
    return () => window.clearInterval(id);
  }, [line]);

  // Follow the butterfly; place the pointer
  useEffect(() => {
    let raf = 0;
    const pos = { x: NaN, y: NaN, side: 1 };
    // Her plate's size, from a ResizeObserver: reading offsetWidth every frame
    // forced a style and layout pass each time
    const size = { w: 0, h: 0 };
    const ro = new ResizeObserver(() => {
      const b = boxRef.current;
      if (b) { size.w = b.offsetWidth; size.h = b.offsetHeight; }
    });
    if (boxRef.current) ro.observe(boxRef.current);
    // Write a style or attribute only when it changes (each write invalidates style)
    const last = new Map<string, string>();
    const put = (key: string, write: (v: string) => void, v: string) => {
      if (last.get(key) === v) return;
      last.set(key, v);
      write(v);
    };
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const a = corAnchor;
      const box = boxRef.current;
      if (box && a.live) {
        const bw = size.w, bh = size.h;
        // Prefer up-right of the butterfly; flip left near the right edge
        if (a.x + OFFSET + bw > a.w - MARGIN) pos.side = -1;
        else if (a.x - OFFSET - bw < MARGIN) pos.side = 1;
        let tx = pos.side > 0 ? a.x + OFFSET : a.x - OFFSET - bw;
        let ty = a.y - OFFSET - bh;
        if (ty < MARGIN) ty = a.y + OFFSET; // no room above: go below
        tx = Math.max(MARGIN, Math.min(a.w - MARGIN - bw, tx));
        ty = Math.max(MARGIN, Math.min(a.h - MARGIN - bh, ty));
        if (Number.isNaN(pos.x)) { pos.x = tx; pos.y = ty; }
        pos.x += (tx - pos.x) * 0.18;
        pos.y += (ty - pos.y) * 0.18;
        box.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0)`;
        put("side", (v) => { box.dataset.side = v; }, pos.side > 0 ? "right" : "left");
      }

      // Leader from her plate to the butterfly while she speaks (Containers)
      const leader = leaderRef.current;
      if (leader && box) {
        const speaking = a.live && box.childElementCount > 0 && !Number.isNaN(pos.x);
        put("leader", (v) => { leader.style.opacity = v; }, speaking ? "1" : "0");
        if (speaking) {
          const bw = size.w, bh = size.h;
          const plate = new DOMRect(pos.x, pos.y, bw, bh);
          const start = anchorOn(plate, { x: a.x, y: a.y });
          // stop just short of her wings
          const dx = a.x - start.x, dy = a.y - start.y, len = Math.hypot(dx, dy) || 1;
          const gap = Math.min(10, len / 2);
          leader.setAttribute("d", leaderPath(start, { x: a.x - (dx / len) * gap, y: a.y - (dy / len) * gap }));
        }
      }

      // Pointer: a ring on the target if it's on screen, else an edge arrow toward it
      const mark = markRef.current, arrow = arrowRef.current;
      const p = a.live ? a.point : null;
      const inside = p && p.x > ARROW_INSET && p.x < a.w - ARROW_INSET && p.y > ARROW_INSET && p.y < a.h - ARROW_INSET;
      if (mark) {
        put("mark", (v) => { mark.style.opacity = v; }, p && inside ? "1" : "0");
        if (p && inside) mark.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
      }
      if (arrow) {
        put("arrow", (v) => { arrow.style.opacity = v; }, p && !inside ? "1" : "0");
        if (p && !inside) {
          // From the screen centre toward the target, clipped to an inset box
          const cx = a.w / 2, cy = a.h / 2, dx = p.x - cx, dy = p.y - cy;
          const hw = a.w / 2 - ARROW_INSET, hh = a.h / 2 - ARROW_INSET;
          const k = Math.min(hw / Math.max(1e-6, Math.abs(dx)), hh / Math.max(1e-6, Math.abs(dy)));
          const ang = Math.atan2(dy, dx) * 180 / Math.PI;
          arrow.style.transform = `translate3d(${cx + dx * k}px, ${cy + dy * k}px, 0) rotate(${ang}deg)`;
        }
      }
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);

  // What the live region says: the latest line, kept when she goes quiet
  const [said, setSaid] = useState("");
  if (line && line.text !== said) setSaid(line.text);

  // The moth's lines (C.A.L.E.B) are in the signal teal, his colour
  const mood = line?.who === "moth" ? "neutral" : line?.mood ?? "neutral";
  const accent = MOOD_ACCENT[mood];
  const typing = !!line && typed < line.text.length;
  const shown = line ? line.text.slice(0, typed) : "";

  return (
    <div className="fixed inset-0 pointer-events-none z-50">
      {/* The one live region (Accessibility): her whole line once, not the
          typewriter; the same line again isn't re-read */}
      <p className="sr-only" aria-live="polite">{said}</p>
      {/* Leader: plate → butterfly, in her mood color */}
      <svg aria-hidden="true" className="projected absolute inset-0 size-full overflow-visible">
        <path ref={leaderRef} fill="none" strokeWidth={1} className="proj-line transition-opacity duration-(--duration-base)" style={{ stroke: mix(accent, 80), opacity: 0 }} />
      </svg>
      {/* The bubble (positioned by the loop above) */}
      <div ref={boxRef} aria-hidden="true" className="absolute left-0 top-0 will-change-transform" style={{ transform: "translate3d(-999px,-999px,0)" }}>
        <AnimatePresence>
          {line && (
            <motion.div
              key={line.key}
              initial={{ opacity: 0, scale: 0.92, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: -4, transition: { duration: DUR.fast, ease: EASE.exit } }}
              transition={{ duration: DUR.base, ease: EASE.enter }}
              className="max-w-[min(320px,70vw)]"
            >
              {/* Her Plate (reading): alive in her mood color while typing */}
              <Plate
                variant="reading"
                alive={typing}
                className="flex flex-col gap-1"
                style={{ borderColor: mix(accent, typing ? 80 : 35), ["--glow-color" as string]: accent }}
              >
                <div className="flex items-center gap-2">
                  <span className="size-1.5 rounded-full animate-pulse" style={{ background: accent }} />
                  <span className="font-mono text-micro uppercase tracking-spaced" style={{ color: MOOD_EYEBROW[mood] }}>{line.who === "moth" ? "C.A.L.E.B" : "C.O.R"}</span>
                </div>
                <p className="text-body leading-snug text-text">
                  {shown}
                  {/* Reserve the full text's space so the plate doesn't grow while typing */}
                  <span className="invisible">{line.text.slice(typed)}</span>
                </p>
              </Plate>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* On-screen target marker */}
      <div ref={markRef} className="proj-line absolute left-0 top-0 opacity-0 transition-opacity duration-(--duration-base)">
        <div className="-translate-x-1/2 -translate-y-1/2 h-10 w-10 rounded-full border animate-ping"
          style={{ borderColor: mix(accent, 60) }} />
      </div>

      {/* Off-screen arrow (points right before rotation) */}
      <div ref={arrowRef} className="proj-line absolute left-0 top-0 opacity-0 transition-opacity duration-(--duration-base)">
        <svg width="26" height="26" viewBox="-13 -13 26 26" className="-translate-x-1/2 -translate-y-1/2 overflow-visible">
          <path d="M -6 -9 L 8 0 L -6 9 L -2 0 Z" style={{ fill: accent }} fillOpacity="0.85" />
        </svg>
      </div>
    </div>
  );
}

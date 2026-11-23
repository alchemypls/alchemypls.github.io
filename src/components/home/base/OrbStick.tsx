"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useReducedMotion } from "framer-motion";
import { cn } from "@/components/shared/lib/utils";
import { PressBurst } from "@/components/shared/ui/effects/PressBurst";
import { Projection } from "@/components/shared/ui/effects/Projection";
import { setOrbCenter } from "@/components/shared/lib/projection";
import { useSurveyStore } from "@/store/surveyStore";
import { getSectionContent } from "@/components/home/pages";
import { SECTIONS, sectionById, type SectionId } from "@/components/home/sections";
import { entryIndex, goToSection, useSectionStore } from "@/components/home/sectionNav";
import { orbInput, pressOrb, type OrbPress } from "@/components/game/play/orbInput";

/**
 * The orb stick (Responsive, Orb): one round controller for the site and the
 * game, bottom-right on the page edge, 136 / 168 / 200 px.
 *
 * Where a pointer goes down picks the zone: inside 70% of the radius is the
 * stick (a tap = button 1: up within 250 ms and under 6 px; anything else
 * steers); the ring within ±50° of 12 o'clock is button 2; the rest of the
 * ring does nothing. The side button (?) left of the ring is Cori.
 *
 * Site: the stick points at a section notch, release goes there · button 1 =
 * next entry (a Readout scrolls down a step; on Play, LAUNCH) · button 2 =
 * previous entry (up). Game: the stick steers (past 85% = thruster) · button 1
 * ties the silk, again lets go · button 2 recalls · ? asks C.O-R.I.
 */

const DEAD = 0.12, AIM = 0.35, THRUST = 0.85, TAP_MS = 250, TAP_PX = 6;
type Zone = "stick" | "b2";
type Lit = "b1" | "b2" | "side" | null;

// Section i sits at i/6 of a turn clockwise from 12 o'clock
const notchAt = (i: number) => {
  const a = (i / SECTIONS.length) * 2 * Math.PI;
  return { left: `${50 + 46 * Math.sin(a)}%`, top: `${50 - 46 * Math.cos(a)}%` };
};

/** Site actions for button 1 (+1) and button 2 (−1). */
function stepSite(d: 1 | -1) {
  const st = useSectionStore.getState();
  const layout = sectionById(st.section)?.layout;
  if (layout === "launch") {
    if (d > 0) useSurveyStore.getState().setGameActive(true);
    return;
  }
  if (layout === "menu-detail") {
    const n = getSectionContent(st.section).entries?.length ?? 0;
    const to = Math.max(0, Math.min(n - 1, entryIndex(st) + d));
    st.selectEntry(to);
    return;
  }
  // Readout: scroll its Frame a step
  const box = document.querySelector<HTMLElement>("#content [data-scroll]");
  box?.scrollBy({
    top: d * box.clientHeight * 0.8,
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
  });
}

export default function OrbStick() {
  const playing = useSurveyStore((s) => s.isGameActive);
  const section = useSectionStore((s) => s.section);
  const calm = useReducedMotion();

  const orbRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; t: number; moved: boolean; zone: Zone } | null>(null);
  const aimedRef = useRef<SectionId | null>(null);
  const [aimed, setAimed] = useState<SectionId | null>(null);
  const [lit, setLit] = useState<Lit>(null);
  const [steering, setSteering] = useState(false);

  // The projection's source: tell it where the orb is
  useEffect(() => {
    const el = orbRef.current;
    if (!el) return;
    const report = () => {
      const r = el.getBoundingClientRect();
      setOrbCenter(r.left + r.width / 2, r.top + r.height / 2, r.width / 2);
    };
    report();
    const ro = new ResizeObserver(report);
    ro.observe(el);
    window.addEventListener("resize", report);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", report);
    };
  }, []);

  const flash = (which: Exclude<Lit, null>) => {
    setLit(which);
    setTimeout(() => setLit((l) => (l === which ? null : l)), 200);
    try {
      navigator.vibrate?.(10);
    } catch {
      /* not allowed */
    }
  };

  const press = (p: OrbPress) => {
    flash(p === "button1" ? "b1" : p === "button2" ? "b2" : "side");
    if (useSurveyStore.getState().isGameActive) pressOrb(p);
    else if (p === "button1") stepSite(1);
    else if (p === "button2") stepSite(-1);
  };

  const aim = (id: SectionId | null) => {
    if (aimedRef.current === id) return;
    aimedRef.current = id;
    setAimed(id);
  };

  const moveStick = (dx: number, dy: number, ease: boolean) => {
    const s = stickRef.current;
    if (!s) return;
    s.style.transition = ease && !calm ? "transform 200ms cubic-bezier(0, 0, 0.2, 1)" : "none";
    s.style.transform = dx || dy ? `translate(${dx}px, ${dy}px)` : "";
  };

  const geom = () => {
    const r = orbRef.current!.getBoundingClientRect();
    return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, R: r.width / 2 };
  };

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current || e.button > 0) return;
    // b2 and the side are real buttons: their own click
    if ((e.target as Element).closest("[data-orb-button]")) return;
    const g = geom(), dx = e.clientX - g.cx, dy = e.clientY - g.cy, dist = Math.hypot(dx, dy) / g.R;
    if (dist > 1) return;
    const zone: Zone | null = dist <= 0.7 ? "stick" : Math.abs(Math.atan2(dx, -dy)) <= (50 * Math.PI) / 180 ? "b2" : null;
    if (!zone) return;
    e.preventDefault();
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, moved: false, zone };
    try {
      orbRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* not capturable */
    }
    if (zone === "stick") setSteering(true);
  };

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < TAP_PX) return;
    d.moved = true;
    if (d.zone !== "stick") return;
    const g = geom(), inner = g.R * 0.7;
    let vx = (e.clientX - g.cx) / inner, vy = (e.clientY - g.cy) / inner;
    const m = Math.hypot(vx, vy);
    if (m > 1) {
      vx /= m;
      vy /= m;
    }
    const mag = Math.min(1, m);
    moveStick(vx * g.R * 0.3, vy * g.R * 0.3, false);
    if (useSurveyStore.getState().isGameActive) {
      orbInput.x = mag < DEAD ? 0 : vx;
      orbInput.y = mag < DEAD ? 0 : vy;
      orbInput.boost = mag > THRUST;
    } else if (mag < AIM) aim(null);
    else {
      const turn = (Math.atan2(vx, -vy) + 2 * Math.PI) % (2 * Math.PI);
      aim(SECTIONS[Math.round((turn / (2 * Math.PI)) * SECTIONS.length) % SECTIONS.length].id);
    }
  };

  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    setSteering(false);
    try {
      orbRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
    const up = e.type === "pointerup";
    if (d.zone === "b2") {
      if (!d.moved && up) press("button2");
      return;
    }
    moveStick(0, 0, true);
    orbInput.x = orbInput.y = 0;
    orbInput.boost = false;
    if (!d.moved && up && e.timeStamp - d.t <= TAP_MS) {
      press("button1");
      return;
    }
    const go = aimedRef.current;
    aim(null);
    if (go && !useSurveyStore.getState().isGameActive) goToSection(go);
  };

  const ring = "rounded-full transition-[box-shadow,color,border-color] duration-(--duration-fast) ease-(--ease-standard)";
  const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal";
  const current = SECTIONS.findIndex((s) => s.id === section);
  const aimedRail = aimed ? sectionById(aimed)?.rail : null;

  return (
    <div
      ref={orbRef}
      data-own-swipe=""
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      className={cn(
        // z 30 on the site (Shape's ladder); over the game canvas (40) in play
        "projected pointer-events-auto fixed touch-none select-none",
        playing ? "z-50" : "z-30",
        "right-[calc(12px+env(safe-area-inset-right))] bottom-[calc(12px+env(safe-area-inset-bottom))] size-[136px]",
        "tablet:right-[calc(24px+env(safe-area-inset-right))] tablet:bottom-[calc(24px+env(safe-area-inset-bottom))] tablet:size-[168px]",
        "desktop:right-[calc(48px+env(safe-area-inset-right))] desktop:bottom-[calc(48px+env(safe-area-inset-bottom))] desktop:size-[200px]",
      )}
    >
      {/* The ring: a see-through frame, frosted outside the tank (the disc
          shows the moth clear) */}
      <span aria-hidden="true" className="absolute inset-0 isolate rounded-full border border-signal/35 bg-void/35">
        <span className="absolute inset-0 -z-20 rounded-full backdrop-blur-xs [mask-image:radial-gradient(circle,transparent_40%,#000_41%)]" />
        <span className="absolute inset-0 -z-10 rounded-full bg-signal/6" />
        <Projection />
      </span>

      {/* Site: a notch per section, the current one gold, the aimed one large */}
      {!playing &&
        SECTIONS.map((s, i) => (
          <span
            key={s.id}
            aria-hidden="true"
            style={notchAt(i)}
            className={cn(
              "pointer-events-none absolute -mt-0.5 -ml-0.5 size-1 rounded-full transition-[transform,background-color] duration-(--duration-fast)",
              i === current ? "bg-gold" : "bg-text-muted/35",
              aimed === s.id && "scale-[1.6] bg-gold",
            )}
          />
        ))}

      {/* The aimed section, above the orb while dialing (the pointer's; keys use the rail) */}
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute bottom-[104%] left-0 w-full text-center font-mono text-micro uppercase tracking-wide text-gold",
          !aimedRail && "invisible",
        )}
      >
        {aimedRail}
      </span>

      {/* Button 2: the ring's top */}
      <button
        type="button"
        data-orb-button=""
        aria-label="Recall / previous"
        onClick={() => press("button2")}
        className={cn(
          "absolute top-[2%] left-[30%] h-[24%] w-[40%] rounded-t-full rounded-b-xl font-mono text-small text-signal hover:text-text [--glow-color:var(--color-signal)]",
          ring,
          focus,
          lit === "b2" && "shadow-glow-active text-text",
        )}
      >
        <span aria-hidden="true">▴</span>
      </button>

      {/* Button 1: the stick (a tap); Enter / Space on it from the keyboard */}
      <button
        ref={stickRef}
        type="button"
        aria-label="Silk / next"
        onClick={(e) => e.detail === 0 && press("button1")}
        className={cn(
          "absolute top-[30%] left-[30%] size-[40%] overflow-hidden border border-gold/89 bg-gold/10 [--glow-color:var(--color-gold)]",
          ring,
          focus,
          (steering || lit === "b1") && "shadow-glow-active bg-gold/16",
        )}
      >
        <PressBurst />
      </button>

      {/* The side: Cori (in the game; her site guide waits on her site lines) */}
      <button
        type="button"
        data-orb-button=""
        aria-label="Cori, help"
        disabled={!playing}
        onClick={() => press("side")}
        className={cn(
          "absolute top-[calc(50%-22px)] right-[calc(100%+8px)] size-11 overflow-hidden border bg-void/35 font-mono text-small backdrop-blur-xs [--glow-color:var(--color-flame)]",
          ring,
          focus,
          playing ? "border-flame text-flame hover:text-text" : "cursor-not-allowed border-text-faint/35 text-text-faint",
          lit === "side" && "shadow-glow-active text-text",
        )}
      >
        <span aria-hidden="true">?</span>
        {playing && <PressBurst />}
      </button>
    </div>
  );
}

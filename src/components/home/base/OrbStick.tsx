"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { AnimatePresence, useReducedMotion } from "framer-motion";
import { cn } from "@/components/shared/lib/utils";
import { PressBurst } from "@/components/shared/ui/effects/PressBurst";
import { Projection } from "@/components/shared/ui/effects/Projection";
import { setOrbCenter } from "@/components/shared/lib/projection";
import { useSurveyStore } from "@/store/surveyStore";
import { hasNewEntries, useSurveyLog } from "@/store/surveyLog";
import { getSectionContent } from "@/components/home/pages";
import { SECTIONS, sectionById, type SectionId } from "@/components/home/sections";
import { entryIndex, goToSection, useSectionStore } from "@/components/home/sectionNav";
import { orbInput, pressOrb, type OrbPress } from "@/components/game/play/orbInput";
import { useOpening } from "@/components/home/opening/openingStore";
import { useCoriSite } from "@/components/home/cori/coriSite";
import { useCoriMenu } from "@/components/shared/lib/coriMenu";
import { playCue, useSound } from "@/components/shared/lib/sound";
import CoriMenu, { coriMenuItems, itemAt } from "./CoriMenu";

/**
 * The orb stick (Responsive, Orb): one round controller for the site and the
 * game, bottom-right on the page edge, 136 / 168 / 200 px.
 *
 * Where a pointer goes down picks the zone: inside 70% of the radius is the
 * stick (a tap = button 1: up within 350 ms and under 6 px; anything else
 * steers); the ring within ±50° of 12 o'clock is button 2; the rest of the
 * ring does nothing. The side button (?) left of the ring is Cori: a tap
 * is her action for where you are, holding it (past TAP_MS) opens her menu
 * (CoriMenu; slide toward an item and let go to pick it).
 *
 * Site: the stick points at a section notch, release goes there · button 1 =
 * next entry (a Readout scrolls down a step; on Play, LAUNCH) · button 2 =
 * previous entry (up) · ? = Cori flies to what matters here (on the tour:
 * NEXT). Game: the stick steers (past 85% = thruster) · button 1
 * ties the silk, again lets go · button 2 recalls · ? asks C.O-R.I.
 */

const DEAD = 0.12, AIM = 0.35, THRUST = 0.85, TAP_MS = 350, TAP_PX = 6;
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

/** A part of the transmitter turning about its centre at its own speed (SMIL: rotates about 0,0). */
function Spin({ dur, reverse = false }: { dur: number; reverse?: boolean }) {
  return <animateTransform attributeName="transform" type="rotate" from="0" to={reverse ? "-360" : "360"} dur={`${dur}s`} repeatCount="indefinite" />;
}

export default function OrbStick() {
  const playing = useSurveyStore((s) => s.isGameActive);
  // The finale playing: the orb stands back (only Disengage stays)
  const away = useSurveyStore((s) => s.showtime) && playing;
  const hasNew = useSurveyLog((s) => hasNewEntries(s)) && playing;
  const section = useSectionStore((s) => s.section);
  const calm = useReducedMotion();
  // The Opening: the transmitter, big in the middle, until it docks (calm: it waits in its corner)
  const phase = useOpening((s) => s.phase);
  const mothOut = useOpening((s) => s.skyReady);
  const transmitting = phase === "transmitter";
  const centred = transmitting && !calm;

  const orbRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; t: number; moved: boolean; zone: Zone } | null>(null);
  const aimedRef = useRef<SectionId | null>(null);
  const [aimed, setAimed] = useState<SectionId | null>(null);
  const [lit, setLit] = useState<Lit>(null);
  const [steering, setSteering] = useState(false);

  // Cori's ? button: tap or hold (her menu)
  const menuOpen = useCoriMenu((s) => s.open);
  const hushed = useCoriMenu((s) => s.hushed);
  const muted = useSound((s) => s.muted);
  const finaleReady = useCoriMenu((s) => s.finaleReady);
  const touring = useCoriMenu((s) => s.touring);
  const sideRef = useRef<HTMLButtonElement>(null);
  const hold = useRef<{ id: number; timer: number; opened: boolean } | null>(null);
  const keyHeld = useRef(false);
  const [hot, setHot] = useState<number | null>(null);
  const [byKey, setByKey] = useState(false);
  const items = coriMenuItems(playing, hushed, muted, finaleReady, touring);
  const openMenu = (keyboard: boolean) => {
    setHot(null);
    setByKey(keyboard);
    playCue("menu.open");
    useCoriMenu.getState().setOpen(true);
    try {
      navigator.vibrate?.(10);
    } catch {
      /* not allowed */
    }
  };
  const closeMenu = useCallback((refocus: boolean) => {
    useCoriMenu.getState().setOpen(false);
    setHot(null);
    if (refocus) sideRef.current?.focus({ preventScroll: true });
  }, []);
  // Leaving or entering the game closes it (its items change)
  useEffect(() => { const m = useCoriMenu.getState(); m.setOpen(false); m.setIndexOpen(false); }, [playing]);

  // The projection's source: tell it where the orb is
  useEffect(() => {
    const el = orbRef.current;
    if (!el) return;
    const report = () => {
      const r = el.getBoundingClientRect();
      setOrbCenter(r.left + r.width / 2, r.top + r.height / 2, r.width / 2);
    };
    report();
    // Docking moves it by transform (no resize): follow it for the move's length
    let raf = 0;
    const until = performance.now() + 1600;
    const follow = () => {
      report();
      if (performance.now() < until) raf = requestAnimationFrame(follow);
    };
    if (phase === "docked") raf = requestAnimationFrame(follow);
    const ro = new ResizeObserver(report);
    ro.observe(el);
    window.addEventListener("resize", report);
    // …and where the move really ended (a slow frame can outlast the follow)
    const onEnd = (e: TransitionEvent) => e.target === el && report();
    el.addEventListener("transitionend", onEnd);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", report);
      el.removeEventListener("transitionend", onEnd);
    };
  }, [phase]);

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
    playCue("ui.press");
    const tour = useCoriSite.getState();
    const menu = useCoriMenu.getState();
    // A window opened from Cori's menu (the Index): tapping her again closes it
    if (p === "side" && menu.indexOpen) menu.setIndexOpen(false);
    else if (useSurveyStore.getState().isGameActive) pressOrb(p);
    else if (p === "side" && tour.stop !== null) tour.next(); // on the tour: NEXT
    else if (p === "side") useCoriMenu.getState().summon(); // Cori to what matters here
    else if (p === "button1" && tour.stop !== null) tour.next(); // NEXT on the tour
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

  // ── Cori's ? : a tap, or a hold that opens her menu ────────────────────
  const sideCentre = () => {
    const r = sideRef.current!.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  const onSideDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (hold.current || e.button > 0) return;
    e.preventDefault();
    // Open already (let go in the middle): a press on ? closes it
    if (menuOpen) {
      closeMenu(false);
      return;
    }
    try {
      sideRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* not capturable */
    }
    const h = { id: e.pointerId, opened: false, timer: 0 };
    h.timer = window.setTimeout(() => {
      h.opened = true;
      openMenu(false);
    }, TAP_MS);
    hold.current = h;
  };
  const onSideMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const h = hold.current;
    if (!h || e.pointerId !== h.id || !h.opened) return;
    const c = sideCentre();
    setHot(itemAt(items, e.clientX - c.x, e.clientY - c.y));
  };
  const onSideUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const h = hold.current;
    if (!h || e.pointerId !== h.id) return;
    hold.current = null;
    clearTimeout(h.timer);
    try {
      sideRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
    const up = e.type === "pointerup";
    if (!h.opened) {
      if (up) press("side");
      return;
    }
    // Let go on an item: pick it; in the middle: the menu stays open
    const c = sideCentre();
    const i = up ? itemAt(items, e.clientX - c.x, e.clientY - c.y) : null;
    if (i !== null) {
      flash("side");
      closeMenu(false);
      playCue("menu.pick");
      items[i].run?.();
    } else if (!up) closeMenu(false);
    else setHot(null);
  };
  // Keys: Enter / Space taps; holding one, ↑, or the menu key opens the menu
  const onSideKey = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const tapKey = e.key === "Enter" || e.key === " ";
    if ((tapKey && e.repeat) || e.key === "ArrowUp" || e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
      e.preventDefault();
      if (tapKey) keyHeld.current = true;
      if (!menuOpen) openMenu(true);
    }
  };
  const onSideKeyUp = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    if (keyHeld.current) e.preventDefault(); // the hold opened the menu: no tap
  };

  const ring = "rounded-full transition-[box-shadow,color,border-color] duration-(--duration-fast) ease-(--ease-standard)";
  const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal";
  const current = SECTIONS.findIndex((s) => s.id === section);
  const aimedRail = aimed ? sectionById(aimed)?.rail : null;

  return (
    <div
      ref={orbRef}
      data-own-swipe=""
      data-cori-spot="orb"
      inert={transmitting || away}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      className={cn(
        // z 30 on the site (Shape's ladder); over the game canvas (40) in play
        "projected pointer-events-auto fixed touch-none select-none",
        playing ? "z-50" : "z-30",
        // Page edge + size per tier, as vars so the transmitter can centre from them
        "[--edge:12px] [--size:136px] tablet:[--edge:24px] tablet:[--size:168px] desktop:[--edge:48px] desktop:[--size:200px]",
        "right-[calc(var(--edge)+env(safe-area-inset-right))] bottom-[calc(var(--edge)+env(safe-area-inset-bottom))] size-(--size)",
        "transition-[translate,scale,opacity] duration-(--duration-scene) ease-(--ease-standard)",
        away && "opacity-0 pointer-events-none",
        centred && "translate-x-[calc(var(--size)/2+var(--edge)-50vw)] translate-y-[calc(var(--size)/2+var(--edge)-50dvh)] scale-150",
      )}
    >
      {/* The transmitter's moving parts: rings, a gear and shapes turning at
          their own speeds, the link ring going out. They fade as it docks. */}
      <svg
        aria-hidden="true"
        viewBox="-100 -100 200 200"
        className={cn(
          "pointer-events-none absolute -inset-[30%] overflow-visible text-signal transition-opacity duration-(--duration-slow)",
          transmitting ? "opacity-100" : "opacity-0",
        )}
      >
        <g>{!calm && <Spin dur={24} />}
          <circle r="96" fill="none" stroke="currentColor" strokeOpacity=".45" strokeDasharray="2 6" />
        </g>
        <g>{!calm && <Spin dur={9} reverse />}
          {/* the gear: teeth as a dashed thick ring */}
          <circle r="86" fill="none" stroke="currentColor" strokeOpacity=".35" strokeWidth="5" strokeDasharray="4 5.2" />
          <circle r="82" fill="none" stroke="currentColor" strokeOpacity=".5" />
        </g>
        <g>{!calm && <Spin dur={14} />}
          <polygon points="0,-90 78,45 -78,45" fill="none" stroke="var(--color-gold)" strokeOpacity=".5" />
        </g>
        <g>{!calm && <Spin dur={19} reverse />}
          <rect x="-60" y="-60" width="120" height="120" fill="none" stroke="currentColor" strokeOpacity=".4" transform="rotate(45)" />
        </g>
        <circle r="70" fill="none" stroke="currentColor" strokeOpacity=".6">
          {/* the link ring: going out, again and again */}
          {!calm && (
            <>
              <animate attributeName="r" values="70;100" dur="2.4s" repeatCount="indefinite" />
              <animate attributeName="stroke-opacity" values=".6;0" dur="2.4s" repeatCount="indefinite" />
            </>
          )}
        </circle>
      </svg>

      {/* The cocoon at the field's centre: it opens when the moth is out */}
      <svg
        aria-hidden="true"
        viewBox="-20 -30 40 60"
        className="pointer-events-none absolute top-[38%] left-[42%] h-[24%] w-[16%] overflow-visible"
      >
        {[-1, 1].map((side) => (
          <g
            key={side}
            className="transition-[transform,opacity] duration-(--duration-slow) ease-(--ease-exit)"
            style={{
              transform: mothOut ? `translateX(${side * 14}px) rotate(${side * 25}deg)` : "none",
              opacity: mothOut ? 0 : 1,
            }}
          >
            <path
              d={side < 0 ? "M0,-28 C-16,-20 -16,20 0,28" : "M0,-28 C16,-20 16,20 0,28"}
              fill="color-mix(in srgb, var(--color-signal) 10%, transparent)"
              stroke="var(--color-signal)"
              strokeOpacity=".9"
            />
            {[-14, -4, 6, 16].map((y) => (
              <path key={y} d={`M0,${y} q${side * 9},-3 ${side * 12},${-1 + y * 0.05}`} fill="none" stroke="var(--color-signal)" strokeOpacity=".5" />
            ))}
          </g>
        ))}
      </svg>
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
          transmitting && "opacity-0",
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
          "absolute isolate top-[30%] left-[30%] size-[40%] overflow-hidden border border-gold/89 bg-gold/10 [--glow-color:var(--color-gold)]",
          ring,
          focus,
          (steering || lit === "b1") && "shadow-glow-active bg-gold/16",
        )}
      >
        <Projection surface={false} /> {/* the ring's rings already cross the disc */}
        <PressBurst />
      </button>

      {/* The side: Cori (a tap: the game asks her, the site calls her over; hold: her menu) */}
      <button
        ref={sideRef}
        type="button"
        data-orb-button=""
        data-cori-button=""
        aria-label={hasNew ? "Cori (hold for her menu), new in the Index" : "Cori (hold for her menu)"}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onPointerDown={onSideDown}
        onPointerMove={onSideMove}
        onPointerUp={onSideUp}
        onPointerCancel={onSideUp}
        onKeyDown={onSideKey}
        onKeyUp={onSideKeyUp}
        onContextMenu={(e) => e.preventDefault()} // a long press on touch: ours, not the browser's
        onClick={(e) => {
          // Pointers tap through onSideUp; this is the keyboard's tap
          if (e.detail !== 0) return;
          if (keyHeld.current) keyHeld.current = false;
          else press("side");
        }}
        className={cn(
          "absolute isolate top-[calc(50%-22px)] right-[calc(100%+8px)] size-11 overflow-hidden border bg-void/35 font-mono text-small backdrop-blur-xs [--glow-color:var(--color-flame)]",
          ring,
          focus,
          "border-flame text-flame hover:text-text",
          lit === "side" && "shadow-glow-active text-text",
          transmitting && "opacity-0",
        )}
      >
        <span aria-hidden="true">?</span>
        <Projection />
        <PressBurst />
      </button>
      {/* New in the Index (game): a dot on the ?'s corner, until the Index is opened */}
      {hasNew && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[calc(50%-26px)] right-[calc(100%+48px)] size-2 rounded-full bg-signal shadow-[0_0_6px_var(--color-signal)]"
        />
      )}
      {/* Her menu, centred on the ? */}
      <div className="pointer-events-none absolute top-1/2 right-[calc(100%+30px)] size-0 [&_[role=menuitem]]:pointer-events-auto">
        <AnimatePresence>
          {menuOpen && <CoriMenu items={items} hot={hot} keyboard={byKey} onClose={closeMenu} />}
        </AnimatePresence>
      </div>
    </div>
  );
}

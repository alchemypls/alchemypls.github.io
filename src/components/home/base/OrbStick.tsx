"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { AnimatePresence } from "framer-motion";
import { createPortal } from "react-dom";
import { useMedia } from "@/components/shared/lib/useMedia";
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
import { useCorSite } from "@/components/home/cor/corSite";
import { useCorMenu } from "@/components/shared/lib/corMenu";
import { playCue, useSound } from "@/components/shared/lib/sound";
import CorMenu, { MAX_W, corMenuItems, itemAt } from "./CorMenu";
import CorIcon from "./CorIcon";
import { prefersReducedMotion } from "@/components/shared/lib/motion";

/**
 * The orb stick (Responsive, Orb): one round controller for the site and the
 * game, bottom-right on the page edge, 136 / 168 / 200 px.
 *
 * Where a pointer goes down picks the zone: inside 70% of the radius is the
 * stick (a tap = button 1: up within 350 ms and under 6 px; anything else
 * steers); the ring does nothing. C.O.R's arc (owner, 2026-12-06) hugs the
 * ring's upper left, from her ? at 9 o'clock up toward 12: a button and a
 * small slider in one. A click is her action for where you are; sliding
 * along it steps (a detent every STEP_DEG, the grip moves a little and
 * springs back); holding it still (past TAP_MS) opens her menu (CorMenu,
 * rows left of the ?; slide onto an item and let go to pick it).
 * (The ring's top button 2 is gone, owner 2026-12-04: hard to use; the
 * game's recall moved into her menu, and so did asking her: Hint, or C.)
 *
 * Site: the stick points at a section notch, release goes there (across) ·
 * button 1 = next entry (a Readout scrolls down a step; on Play, LAUNCH) ·
 * the arc: click = she comes over (on the tour, NEXT); slide = up and down
 * the section's entries (round at the ends; a Readout scrolls a step), and
 * she follows when you let go. Game: the stick floats from where the thumb lands and asks for a speed (out to the orb's rim = thruster)
 * · button 1 ties the silk, again lets go · the arc: click = the silk lets
 * go and comes back (recall; or take her finale offer while it's up); slide = Nearby, stepping through
 * the unlogged things in reach, nearest first.
 */

const DEAD = 0.12, AIM = 0.35, THRUST = 0.85, TAP_MS = 350, TAP_PX = 6;
/**
 * In the game the stick floats (playtests, 2026-12-10): its centre is where
 * the thumb went down, full tilt the orb's radius from there (the whole orb
 * for fine moves, owner), and past that the centre trails the thumb. The
 * tilt is the speed asked for (a crawl at DEAD, full speed by THRUST); at
 * full tilt the stick's edge meets the orb's rim and the thruster fires.
 */
const EDGE = 0.97, CRAWL = 0.1;
/** The stick (40% of the orb) travels this × the orb's radius to touch its rim. */
const NUB_TRAVEL = 0.6;
/**
 * C.O.R's arc, in degrees clockwise from 12 o'clock round the orb's centre:
 * her ? sits at ARC_FROM, the band runs to ARC_TO (on phones ARC_TO_PHONE:
 * the content's frame comes down to the orb's top there), its middle ARC_OUT px out
 * from the ring, ARC_W px wide. A slide steps once per STEP_DEG; the grip
 * travels at most GRIP_DEG either way.
 */
const ARC_FROM = 270, ARC_TO = 334, ARC_TO_PHONE = 314, ARC_OUT = 30, ARC_W = 24, STEP_DEG = 12, GRIP_DEG = 16;
const rad = (deg: number) => (deg * Math.PI) / 180;
/** A point `r` px out from the centre at `deg` (clockwise from 12), y down. */
const polar = (deg: number, r: number) => ({ x: r * Math.sin(rad(deg)), y: -r * Math.cos(rad(deg)) });
type Lit = "b1" | "side" | null;

// Section i sits at i/6 of a turn clockwise from 12 o'clock
const notchAt = (i: number) => {
  const a = (i / SECTIONS.length) * 2 * Math.PI;
  return { left: `${50 + 46 * Math.sin(a)}%`, top: `${50 - 46 * Math.cos(a)}%` };
};

/**
 * A step through the section: `dir` 1 = the next entry, -1 = the one before
 * (a Readout scrolls a step). `wrap`: past an end, round to the other.
 */
function stepSite(wrap = false, dir: 1 | -1 = 1) {
  const st = useSectionStore.getState();
  const layout = sectionById(st.section)?.layout;
  if (layout === "menu-detail") {
    const n = getSectionContent(st.section).entries?.length ?? 0;
    if (!n) return;
    const at = entryIndex(st), to = at + dir;
    st.selectEntry(to >= 0 && to < n ? to : wrap ? (to + n) % n : at);
    return;
  }
  // Readout: scroll its Frame a step (round to the other end when wrapping)
  const box = document.querySelector<HTMLElement>("#content [data-scroll]");
  if (!box) return;
  const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  const atEnd = dir > 0 ? box.scrollTop + box.clientHeight >= box.scrollHeight - 1 : box.scrollTop <= 1;
  if (wrap && atEnd) box.scrollTo({ top: dir > 0 ? 0 : box.scrollHeight, behavior });
  else box.scrollBy({ top: dir * box.clientHeight * 0.8, behavior });
}

export default function OrbStick() {
  const playing = useSurveyStore((s) => s.isGameActive);
  // The finale playing: the orb stands back (only Disengage stays)
  const away = useSurveyStore((s) => s.showtime) && playing;
  const hasNew = useSurveyLog((s) => hasNewEntries(s)) && playing;
  const section = useSectionStore((s) => s.section);
  // SSR-safe: framer's hook would read the real preference at hydration (Codex's audit)
  const calm = useMedia("(prefers-reduced-motion: reduce)");
  // The Opening: the transmitter, big in the middle, until it docks (calm: it waits in its corner)
  const phase = useOpening((s) => s.phase);
  const mothOut = useOpening((s) => s.skyReady);
  const transmitting = phase === "transmitter";
  // C.O.R's button and arc: hidden in the transmitter until the bumper's eye is open on it
  const orbOpen = useOpening((s) => s.orbOpen);
  const corHidden = transmitting && !orbOpen;
  // The touch layout (owner, 2026-12-11), in the game on touch-only screens:
  // the right half of the screen is the stick, the orb only shows it (its
  // stick, the thruster on its rim, the gauge round it); Silk (held: latch,
  // let go: slingshot) and C.O.R's button sit bottom left
  const fine = useMedia("(any-pointer: fine)");
  const pad = playing && !fine && !away;
  const centred = transmitting && !calm;

  const orbRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef<HTMLButtonElement>(null);
  /** The touch layout: the faint ring where the thumb went down, and the gauge round the orb. */
  const baseRef = useRef<HTMLDivElement>(null);
  const gaugeRef = useRef<SVGCircleElement>(null);
  const silkId = useRef(-1);
  const drag = useRef<{ id: number; x: number; y: number; t: number; moved: boolean; ax: number; ay: number } | null>(null);
  const aimedRef = useRef<SectionId | null>(null);
  const [aimed, setAimed] = useState<SectionId | null>(null);
  const [lit, setLit] = useState<Lit>(null);
  const [steering, setSteering] = useState(false);

  // C.O.R's ? button: tap or hold (her menu)
  const menuOpen = useCorMenu((s) => s.open);
  const hushed = useCorMenu((s) => s.hushed);
  const muted = useSound((s) => s.muted);
  const finaleReady = useCorMenu((s) => s.finaleReady);
  const touring = useCorMenu((s) => s.touring);
  const sideRef = useRef<HTMLButtonElement>(null);
  const gripRef = useRef<SVGGElement>(null);
  /** A press on the arc: where it went down (px, and its angle round the orb), the detents passed. */
  const hold = useRef<{
    id: number; timer: number; opened: boolean;
    x: number; y: number; deg: number; sliding: boolean; steps: number; sounded: boolean;
  } | null>(null);
  /** The orb's radius (px), for drawing the arc. */
  const [radius, setRadius] = useState(0);
  /** How wide her menu's rows may run (px): to the screen's left edge, at most MAX_W. */
  const [menuW, setMenuW] = useState(MAX_W);
  const keyHeld = useRef(false);
  const [hot, setHot] = useState<number | null>(null);
  const [byKey, setByKey] = useState(false);
  const items = corMenuItems(playing, hushed, muted, finaleReady, touring);
  const openMenu = (keyboard: boolean) => {
    setHot(null);
    const r = sideRef.current?.getBoundingClientRect();
    // Rows run left of the ? (the touch layout: right of it, from the screen's left)
    const room = r ? (pad ? window.innerWidth - r.right : r.left) : MAX_W;
    setMenuW(Math.max(120, Math.min(MAX_W, room - 8 - 12)));
    setByKey(keyboard);
    playCue("menu.open");
    useCorMenu.getState().setOpen(true);
    try {
      navigator.vibrate?.(10);
    } catch {
      /* not allowed */
    }
  };
  const closeMenu = useCallback((refocus: boolean) => {
    useCorMenu.getState().setOpen(false);
    setHot(null);
    if (refocus) sideRef.current?.focus({ preventScroll: true });
  }, []);
  // Leaving or entering the game closes it (its items change)
  useEffect(() => { const m = useCorMenu.getState(); m.setOpen(false); m.setIndexOpen(false); }, [playing]);

  // The projection's source: tell it where the orb is
  useEffect(() => {
    const el = orbRef.current;
    if (!el) return;
    const report = () => {
      const r = el.getBoundingClientRect();
      setOrbCenter(r.left + r.width / 2, r.top + r.height / 2, r.width / 2);
      setRadius(el.offsetWidth / 2); // untransformed (the transmitter scales it)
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

  // The touch layout: the thruster's gauge round the orb, from the game each frame
  const [silkHeld, setSilkHeld] = useState(false);
  useEffect(() => {
    if (!pad) {
      orbRef.current?.removeAttribute("data-boost");
      return;
    }
    let raf = 0;
    const tick = () => {
      const c = gaugeRef.current, gg = orbInput.gauge;
      if (c) {
        c.style.strokeDashoffset = String(100 - gg.frac * 100);
        c.style.stroke = gg.dry ? "var(--color-text-faint)" : gg.free ? "var(--color-gold)" : "var(--color-flame)";
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      // Out of the layout mid-press: let go of everything it held
      if (silkId.current !== -1) { silkId.current = -1; pressOrb("silkUp"); setSilkHeld(false); }
    };
  }, [pad]);
  const onSilkDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (silkId.current !== -1 || e.button > 0) return;
    e.preventDefault();
    silkId.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* not capturable */
    }
    setSilkHeld(true);
    pressOrb("silkDown");
    try {
      navigator.vibrate?.(10);
    } catch {
      /* not allowed */
    }
  };
  const onSilkUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.pointerId !== silkId.current) return;
    silkId.current = -1;
    setSilkHeld(false);
    pressOrb("silkUp");
  };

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
    flash(p === "button1" ? "b1" : "side");
    playCue("ui.press");
    const tour = useCorSite.getState();
    const menu = useCorMenu.getState();
    // A window opened from C.O.R's menu (the Index): clicking her again closes it
    if (p === "side" && menu.indexOpen) menu.setIndexOpen(false);
    else if (useSurveyStore.getState().isGameActive) pressOrb(p); // the arc: the silk back (or her offer)
    else if (p === "side" && tour.stop !== null) tour.next(); // on the tour: NEXT
    else if (p === "side") menu.summon(); // she comes over to the entry you're on
    else if (p === "button1" && tour.stop !== null) tour.next(); // NEXT on the tour
    else if (p === "button1" && sectionById(useSectionStore.getState().section)?.layout === "launch") {
      // Not before the sky can draw (Codex's audit: the HUD over a scene that couldn't render)
      if (useOpening.getState().skyReady) useSurveyStore.getState().setGameActive(true);
    }
    else if (p === "button1") stepSite();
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
    // The side is a real button: its own click
    if ((e.target as Element).closest("[data-orb-button]")) return;
    const g = geom(), dist = Math.hypot(e.clientX - g.cx, e.clientY - g.cy) / g.R;
    if (dist > 0.7) return; // the ring: nothing
    e.preventDefault();
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, moved: false, ax: e.clientX, ay: e.clientY };
    try {
      orbRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* not capturable */
    }
    setSteering(true);
  };

  /** The touch layout's start ring: centred on the stick's centre, the stick's reach across. */
  const showBase = (x: number, y: number, r: number) => {
    const b = baseRef.current;
    if (!b) return;
    b.style.width = b.style.height = `${r * 2}px`;
    b.style.transform = `translate(${x - r}px, ${y - r}px)`;
    b.style.opacity = "1";
  };
  const hideBase = () => {
    if (baseRef.current) baseRef.current.style.opacity = "0";
  };
  const setBoost = (on: boolean) => {
    orbInput.boost = on;
    orbRef.current?.toggleAttribute("data-boost", on);
  };
  // The touch layout's right half: a press anywhere there is the stick
  const onZoneDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current) return;
    e.preventDefault();
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, moved: false, ax: e.clientX, ay: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* not capturable */
    }
    showBase(e.clientX, e.clientY, geom().R);
    setSteering(true);
  };

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < TAP_PX) return;
    d.moved = true;
    const g = geom();
    if (useSurveyStore.getState().isGameActive) {
      // The floating stick: from where the thumb went down, the centre trailing past the orb's radius
      const TRAVEL = g.R;
      let vx = e.clientX - d.ax, vy = e.clientY - d.ay;
      const len = Math.hypot(vx, vy);
      if (len > TRAVEL) {
        d.ax += (vx * (len - TRAVEL)) / len;
        d.ay += (vy * (len - TRAVEL)) / len;
        vx = e.clientX - d.ax;
        vy = e.clientY - d.ay;
      }
      const tilt = Math.min(1, len / TRAVEL);
      if (pad) showBase(d.ax, d.ay, TRAVEL);
      const ux = len > 0 ? vx / Math.hypot(vx, vy) : 0, uy = len > 0 ? vy / Math.hypot(vx, vy) : 0;
      moveStick(ux * tilt * g.R * NUB_TRAVEL, uy * tilt * g.R * NUB_TRAVEL, false);
      const speed = tilt < DEAD ? 0 : CRAWL + (1 - CRAWL) * Math.min(1, (tilt - DEAD) / (THRUST - DEAD));
      orbInput.x = ux * speed;
      orbInput.y = uy * speed;
      setBoost(tilt >= EDGE);
      return;
    }
    const inner = g.R * 0.7;
    let vx = (e.clientX - g.cx) / inner, vy = (e.clientY - g.cy) / inner;
    const m = Math.hypot(vx, vy);
    if (m > 1) {
      vx /= m;
      vy /= m;
    }
    const mag = Math.min(1, m);
    moveStick(vx * g.R * 0.3, vy * g.R * 0.3, false);
    if (mag < AIM) aim(null);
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
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
    const up = e.type === "pointerup";
    moveStick(0, 0, true);
    orbInput.x = orbInput.y = 0;
    setBoost(false);
    hideBase();
    if (pad) return; // the touch layout's stick only steers: Silk latches
    if (!d.moved && up && e.timeStamp - d.t <= TAP_MS) {
      press("button1");
      return;
    }
    const go = aimedRef.current;
    aim(null);
    if (go && !useSurveyStore.getState().isGameActive) goToSection(go);
  };

  // ── C.O.R's arc: a click, a slide (steps), or a hold that opens her menu ──
  /**
   * One detent of the slider: `dir` 1 = down (the next), -1 = up (the one
   * before). `quiet`: no sound; a slide sounds once, on its first step.
   */
  const slideStep = (dir: 1 | -1, quiet = false) => {
    flash("side");
    if (useSurveyStore.getState().isGameActive) useCorMenu.getState().stepNearby(dir, quiet);
    else {
      if (!quiet) playCue("ui.step");
      if (sectionById(useSectionStore.getState().section)?.layout !== "launch") stepSite(true, dir);
    }
  };
  /** The site after a slide (or arrow keys): she comes over to where you stopped. */
  const slideDone = () => {
    if (!useSurveyStore.getState().isGameActive && useCorSite.getState().stop === null) useCorMenu.getState().summon();
  };
  const moveGrip = (deg: number, ease: boolean) => {
    const el = gripRef.current;
    if (!el) return;
    el.style.transition = ease && !calm ? "transform 220ms cubic-bezier(0.2, 1.4, 0.4, 1)" : "none";
    el.style.transform = deg ? `rotate(${deg}deg)` : "";
  };
  /** Degrees clockwise from 12 round the orb's centre. */
  const angleOf = (x: number, y: number) => {
    const g = geom();
    return (Math.atan2(x - g.cx, -(y - g.cy)) * 180) / Math.PI;
  };
  const onSideDown = (e: ReactPointerEvent<Element>) => {
    if (hold.current || e.button > 0) return;
    e.preventDefault();
    // Open already (let go in the middle): a press on the arc closes it
    if (menuOpen) {
      closeMenu(false);
      return;
    }
    try {
      sideRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* not capturable */
    }
    const h = { id: e.pointerId, opened: false, timer: 0, x: e.clientX, y: e.clientY, deg: angleOf(e.clientX, e.clientY), sliding: false, steps: 0, sounded: false };
    h.timer = window.setTimeout(() => {
      h.opened = true;
      openMenu(false);
    }, TAP_MS);
    hold.current = h;
  };
  const onSideMove = (e: ReactPointerEvent<Element>) => {
    const h = hold.current;
    if (!h || e.pointerId !== h.id) return;
    if (h.opened) {
      setHot(itemAt(items, e.clientX, e.clientY));
      return;
    }
    if (!h.sliding && Math.hypot(e.clientX - h.x, e.clientY - h.y) < TAP_PX) return;
    if (!h.sliding) {
      h.sliding = true;
      clearTimeout(h.timer); // a slide never opens the menu
    }
    // Round the orb: clockwise (up the arc) is up the list
    let d = angleOf(e.clientX, e.clientY) - h.deg;
    d = ((d + 540) % 360) - 180;
    moveGrip(Math.max(-GRIP_DEG, Math.min(GRIP_DEG, d)), false);
    const steps = Math.trunc(d / STEP_DEG);
    while (h.steps !== steps) {
      const dir = steps > h.steps ? 1 : -1;
      h.steps += dir;
      slideStep(dir > 0 ? -1 : 1, h.sounded);
      h.sounded = true;
    }
  };
  const onSideUp = (e: ReactPointerEvent<Element>) => {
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
    if (h.sliding) {
      moveGrip(0, true);
      if (h.steps) slideDone();
      return;
    }
    if (!h.opened) {
      if (up) press("side");
      return;
    }
    // Let go on an item: pick it; in the middle: the menu stays open
    const i = up ? itemAt(items, e.clientX, e.clientY) : null;
    if (i !== null) {
      flash("side");
      closeMenu(false);
      playCue("menu.pick");
      items[i].run?.();
    } else if (!up) closeMenu(false);
    else setHot(null);
  };
  // Keys: Enter / Space click; ↑ / ↓ slide a step; holding Enter / Space, or the menu key, opens the menu
  const onSideKey = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const tapKey = e.key === "Enter" || e.key === " ";
    if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !menuOpen) {
      e.preventDefault();
      slideStep(e.key === "ArrowUp" ? -1 : 1);
      slideDone();
      return;
    }
    if ((tapKey && e.repeat) || e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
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
      data-cor-spot="orb"
      inert={transmitting || away}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      className={cn(
        // z 30 on the site (Shape's ladder); over the game canvas (40) in play
        "projected pointer-events-auto fixed touch-none select-none",
        // …and over the content while C.O.R's menu is open, so it's never under a panel
        playing || menuOpen ? "z-50" : "z-30",
        // Page edge + size per tier, as vars so the transmitter can centre from them
        "[--edge:12px] [--size:136px] tablet:[--edge:24px] tablet:[--size:168px] desktop:[--edge:48px] desktop:[--size:200px]",
        "right-[calc(var(--edge)+env(safe-area-inset-right))] bottom-[calc(var(--edge)+env(safe-area-inset-bottom))] size-(--size)",
        "transition-[translate,scale,opacity] duration-(--duration-scene) ease-(--ease-standard)",
        away && "opacity-0 pointer-events-none",
        // The touch layout: the orb only shows the stick (its buttons, moved left, still take presses);
        // --pad-x is the screen's left edge (plus the page edge) from the orb's own
        pad && "pointer-events-none [--pad-x:calc(var(--edge)*2+var(--size)+env(safe-area-inset-left)+env(safe-area-inset-right)-100vw)]",
        centred && "translate-x-[calc(var(--size)/2+var(--edge)-50vw)] translate-y-[calc(var(--size)/2+var(--edge)-50dvh)] scale-150",
        // The Opening: hidden until the bumper's eye opens on it, then whole (home/opening/Bumper)
        "motion-safe:[html[data-opening]_&]:[clip-path:inset(calc(50%_-_var(--orb-reveal,0)_*_51%)_-100%_calc(50%_-_var(--orb-reveal,0)_*_51%)_-100%)]",
      )}
    >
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
      <span aria-hidden="true" className="absolute inset-0 isolate rounded-full border border-signal/35 bg-void/35 transition-[border-color,box-shadow] duration-(--duration-fast) [--glow-color:var(--color-flame)] [[data-boost]>&]:border-flame [[data-boost]>&]:shadow-glow-active">
        <span className="absolute inset-0 -z-20 rounded-full backdrop-blur-xs [mask-image:radial-gradient(circle,transparent_40%,#000_41%)]" />
        <span className="absolute inset-0 -z-10 rounded-full bg-signal/6" />
        <Projection />
      </span>

      {/* The touch layout: the thruster's gauge round the rim (flame; gold while it's free; faint when dry) */}
      {pad && (
        <svg aria-hidden="true" viewBox="0 0 100 100" className="pointer-events-none absolute -inset-1.5 size-[calc(100%+12px)] -rotate-90 overflow-visible">
          <circle ref={gaugeRef} cx="50" cy="50" r="49" pathLength={100} fill="none" strokeWidth="2" vectorEffect="non-scaling-stroke"
            strokeDasharray="100" strokeOpacity=".8" strokeLinecap="round" />
        </svg>
      )}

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

      {/* C.O.R's arc: the band up the ring's upper left (slide it; it's one control with the ? below) */}
      {radius > 0 && <CorArc radius={radius} lit={lit === "side"} hidden={corHidden || pad} drawIn={transmitting} gripRef={gripRef}
        onPointerDown={onSideDown} onPointerMove={onSideMove} onPointerUp={onSideUp} onPointerCancel={onSideUp} />}
      {/* Her ? at the arc's foot (a click: the site calls her over, the game disengages; slide: steps; hold: her menu) */}
      <button
        ref={sideRef}
        type="button"
        data-orb-button=""
        data-cor-button=""
        aria-label={
          (playing ? "C.O.R: silk back (arrows: Nearby; hold: her menu)" : "C.O.R: call her over (arrows: entries; hold: her menu)") +
          (hasNew ? ", new in the Index" : "")
        }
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
          "absolute isolate size-11 overflow-hidden border bg-void/35 font-mono text-small backdrop-blur-xs [--glow-color:var(--color-flame)]",
          // The touch layout: bottom left, over Silk; else left of the orb, at its middle
          pad ? "pointer-events-auto bottom-[104px] left-(--pad-x)" : "top-[calc(50%-22px)] right-[calc(100%+8px)]",
          ring,
          focus,
          "border-flame text-flame hover:text-text",
          lit === "side" && "shadow-glow-active text-text",
          // In the bumper's ending it pops in (then the arc draws up from it)
          "transition-[opacity,scale,box-shadow,color] duration-(--duration-slow) ease-(--ease-enter)",
          corHidden && "opacity-0 scale-60",
        )}
      >
        <CorIcon className="pointer-events-none absolute inset-0 m-auto size-[30px]" />
        <Projection />
        <PressBurst />
      </button>
      {/* New in the Index (game): a dot on the ?'s corner, until the Index is opened */}
      {hasNew && (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute size-2 rounded-full bg-signal shadow-[0_0_6px_var(--color-signal)]",
            pad ? "bottom-[144px] left-[calc(var(--pad-x)+40px)]" : "top-[calc(50%-26px)] right-[calc(100%+48px)]",
          )}
        />
      )}
      {/* Her menu: rows left of the ?, from its centre (nothing over the arc); the touch layout: right of it */}
      <div className={cn(
        "pointer-events-none absolute size-0 [&_[role=menuitem]]:pointer-events-auto",
        pad ? "bottom-[126px] left-[calc(var(--pad-x)+22px)]" : "top-1/2 right-[calc(100%+30px)]",
      )}>
        <AnimatePresence>
          {menuOpen && <CorMenu items={items} hot={hot} keyboard={byKey} onClose={closeMenu} width={menuW} side={pad ? "right" : "left"} />}
        </AnimatePresence>
      </div>
      {/* The touch layout's Silk: held like the mouse (press: latch; let go: the slingshot) */}
      {pad && (
        <button
          type="button"
          data-orb-button=""
          aria-label="Silk (hold: latch and tie; let go: slingshot)"
          onPointerDown={onSilkDown}
          onPointerUp={onSilkUp}
          onPointerCancel={onSilkUp}
          onContextMenu={(e) => e.preventDefault()}
          className={cn(
            "pointer-events-auto absolute bottom-0 left-(--pad-x) isolate size-[88px] touch-none select-none overflow-hidden border border-gold/89 bg-void/35 font-mono text-small uppercase tracking-spaced text-gold backdrop-blur-xs [--glow-color:var(--color-gold)]",
            ring,
            silkHeld && "shadow-glow-active bg-gold/16 text-text",
          )}
        >
          Silk
          <Projection />
          <PressBurst />
        </button>
      )}
      {/* The touch layout's stick: the right half of the screen, its centre where the thumb lands (a faint ring) */}
      {pad && typeof document !== "undefined" && createPortal(
        <div
          aria-hidden="true"
          data-own-swipe=""
          // (A portal's events still bubble up React's tree, to the orb's own handlers: stop them here)
          onPointerDown={(e) => { e.stopPropagation(); onZoneDown(e); }}
          onPointerMove={(e) => { e.stopPropagation(); onMove(e); }}
          onPointerUp={(e) => { e.stopPropagation(); onUp(e); }}
          onPointerCancel={(e) => { e.stopPropagation(); onUp(e); }}
          className="fixed inset-y-0 right-0 z-45 w-1/2 touch-none select-none"
        >
          <div ref={baseRef} className="pointer-events-none absolute top-0 left-0 rounded-full border border-signal/30 bg-signal/4 opacity-0 transition-opacity duration-(--duration-fast)" style={{ position: "fixed" }} />
        </div>,
        document.body,
      )}
    </div>
  );
}

/**
 * C.O.R's arc, drawn: a band ARC_W px wide, ARC_OUT px out from the ring, from
 * the ? (ARC_FROM, under the ? button) to ARC_TO (phones: ARC_TO_PHONE), with a grip of three ticks
 * mid-way that the slider turns a little (OrbStick moves it by `gripRef`).
 * The band takes the pointer (its own shape only); the keyboard has the ?.
 */
function CorArc({
  radius, lit, hidden, drawIn, gripRef, ...handlers
}: {
  radius: number;
  lit: boolean;
  hidden: boolean;
  /** Shown in the Opening (the bumper's ending): its edge draws up from her button. */
  drawIn: boolean;
  gripRef: RefObject<SVGGElement | null>;
  onPointerDown: (e: ReactPointerEvent<Element>) => void;
  onPointerMove: (e: ReactPointerEvent<Element>) => void;
  onPointerUp: (e: ReactPointerEvent<Element>) => void;
  onPointerCancel: (e: ReactPointerEvent<Element>) => void;
}) {
  const to = radius < 80 ? ARC_TO_PHONE : ARC_TO; // the phone orb is 136 px
  const rc = radius + ARC_OUT, h = ARC_W / 2, ro = rc + h, ri = rc - h, S = Math.ceil(ro + 4);
  const p = (deg: number, r: number) => {
    const q = polar(deg, r);
    return `${q.x.toFixed(2)} ${q.y.toFixed(2)}`;
  };
  // The band starts where its edges meet the ?'s rim (22 px radius), square
  // there with no edge line (it runs under the ?), and ends round
  const from = ARC_FROM + (Math.sqrt(22 * 22 - h * h) / rc) * (180 / Math.PI);
  const edge =
    `M ${p(from, ro)} A ${ro} ${ro} 0 0 1 ${p(to, ro)} A ${h} ${h} 0 0 1 ${p(to, ri)} ` +
    `A ${ri} ${ri} 0 0 0 ${p(from, ri)}`;
  const band = `${edge} Z`;
  // The grip sits mid-way along what shows past the ?
  const mid = (from + to) / 2;
  // Coming in during the Opening: the edge draws from the button up and round (calm: it just fades)
  const edgeRef = useRef<SVGPathElement>(null);
  const shownIn = !hidden && drawIn;
  useEffect(() => {
    const el = edgeRef.current;
    if (!shownIn || !el || prefersReducedMotion()) return;
    el.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 800, delay: 250, easing: "cubic-bezier(.4,0,.2,1)", fill: "backwards" });
  }, [shownIn]);
  return (
    <svg
      aria-hidden="true"
      data-orb-button=""
      viewBox={`${-S} ${-S} ${2 * S} ${2 * S}`}
      width={2 * S}
      height={2 * S}
      style={{ left: `calc(50% - ${S}px)`, top: `calc(50% - ${S}px)` }}
      className={cn(
        "pointer-events-none absolute overflow-visible transition-opacity duration-(--duration-slow)",
        hidden && "opacity-0",
      )}
    >
      <path
        d={band}
        {...handlers}
        onContextMenu={(e) => e.preventDefault()}
        style={{ pointerEvents: hidden ? "none" : "fill", fill: "color-mix(in srgb, var(--color-void) 35%, transparent)" }}
      />
      <path
        ref={edgeRef}
        d={edge}
        fill="none"
        pathLength={1}
        strokeDasharray={1}
        className={cn(
          "pointer-events-none stroke-flame transition-[filter] duration-(--duration-fast)",
          lit && "drop-shadow-[0_0_6px_var(--color-flame)]",
        )}
      />
      <g ref={gripRef} className="pointer-events-none stroke-flame/80" strokeLinecap="round">
        {[-4, 0, 4].map((o) => (
          <line key={o} x1={polar(mid + o, ri + 6).x} y1={polar(mid + o, ri + 6).y} x2={polar(mid + o, ro - 6).x} y2={polar(mid + o, ro - 6).y} />
        ))}
      </g>
    </svg>
  );
}

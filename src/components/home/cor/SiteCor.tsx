"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { drawFireButterfly } from "@/components/game/fx/butterfly";
import { createMothAnimator, mothPose, stepMothAnimator } from "@/components/game/fx/mothAnimator";
import { dropoutWing, newDropoutClock } from "@/components/game/fx/avatarProjection";
import { TYPE_RATE } from "@/components/game/cor/director";
import { DUR, EASE, prefersReducedMotion } from "@/components/shared/lib/motion";
import { orbCenter, pulse, pulseRadius } from "@/components/shared/lib/projection";
import { anchorOn, leaderPath } from "@/components/shared/ui/Leader";
import { useProjectedLine } from "@/components/shared/ui/effects/useProjectedLine";
import { Plate } from "@/components/shared/ui/containers/Frame";
import { Button } from "@/components/shared/ui/Button";
import { useSurveyStore } from "@/store/surveyStore";
import { goToSection, useSectionStore } from "@/components/home/sectionNav";
import { useOpening } from "@/components/home/opening/openingStore";
import { useCorMenu } from "@/components/shared/lib/corMenu";
import { playCue } from "@/components/shared/lib/sound";
import { BEAM_TIME, Beam, beamRunning, drawBeam, drawBuilt, mothBuilt, startBeam } from "@/components/game/fx/beam";
import { SPOTS, lineOrMarker, tourDone, tourStops, useCorSite } from "./corSite";

/**
 * C.O.R on the site (Story, Opening, Orb & C.O.R): the fire butterfly, flying
 * over the page as she does in the game. She sparks out of the orb once
 * space is on, gives her welcome and the tour (once; the orb's ? menu replays it),
 * then lands on what matters in each section, and between times idles:
 * a loop (40%), a rest on a frame's corner (35%), a visit to the moth (25%).
 *
 * She speaks only on landing somewhere that has a line, on a Plate beside
 * her (the side with more room, never over what she sits on) tied to her by
 * a leader; 4–9 s by length, or until NEXT on the tour. One polite live
 * region reads each line once. Each landing on a spot sends a pulse.
 * Calm: no flight and no idles; she appears where she goes, lines whole.
 */

type Pt = { x: number; y: number };
/** corner: a top corner; "side": the left edge, beside it (her body off the text). */
type Corner = "left" | "right" | "side";
type Perch = { el: Element; fx: number; corner?: Corner };
type Say = { key: number; text: string; tour: boolean };

/** On screen (its rect only: cheap enough to follow every frame). */
const onScreen = (el: Element | null): el is Element => {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth;
};
/** On screen and not hidden. */
const visible = (el: Element | null): el is Element => onScreen(el) && getComputedStyle(el).visibility !== "hidden";
const find = (sel: string) => Array.from(document.querySelectorAll(sel)).find(visible) ?? null;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Where she sits on a perch: on its top edge (or a top corner, or beside its left edge). */
function perchPoint(p: Perch, span: number, style = true): Pt | null {
  if (!(style ? visible(p.el) : onScreen(p.el))) return null;
  const r = p.el.getBoundingClientRect();
  if (p.corner === "side") {
    // Level with its first line (a tall open entry: its heading), clear of the screen's edge
    return { x: Math.max(span * 0.45, r.left - span * 0.3), y: r.top + Math.min(r.height / 2, 18) };
  }
  const x = p.corner === "left" ? r.left : p.corner === "right" ? r.right : r.left + r.width * p.fx;
  return { x, y: r.top - span * 0.38 }; // her body above the edge, off what's under it
}

/** What her plate must not cover: frames and plates, the info readout, the rail, comms, the orb. */
function blocks(plate: Element): DOMRect[] {
  const els = new Set<Element>();
  document.querySelectorAll("[data-tick]").forEach((t) => t.parentElement && els.add(t.parentElement));
  document.querySelectorAll("[data-info], nav[aria-label=Sections], aside[aria-label=Links], [data-cor-spot=orb], [data-cor-spot=launch]").forEach((e) => els.add(e));
  return Array.from(els)
    .filter((e) => !plate.contains(e) && !e.contains(plate) && visible(e))
    .map((e) => e.getBoundingClientRect())
    .filter((r) => r.width < window.innerWidth * 0.95 || r.height < window.innerHeight * 0.95); // not whole-screen layers
}

/** Her plate's place: the spot around her that covers the least, then the nearest. */
function placePlate(at: Pt, pw: number, ph: number, W: number, H: number, plate: Element): Pt {
  const g = 18;
  const tries: Pt[] = [
    { x: at.x + g, y: at.y - ph - g }, { x: at.x - pw - g, y: at.y - ph - g },
    { x: at.x + g, y: at.y + g * 2 }, { x: at.x - pw - g, y: at.y + g * 2 },
    { x: at.x + g * 2, y: at.y - ph / 2 }, { x: at.x - pw - g * 2, y: at.y - ph / 2 },
    { x: at.x - pw / 2, y: at.y - ph - g * 3 }, { x: at.x - pw / 2, y: at.y + g * 3 },
    { x: at.x + g, y: at.y - ph - 120 }, { x: at.x - pw - g, y: at.y - ph - 120 },
  ];
  const rects = blocks(plate);
  let best = tries[0], score = Infinity;
  for (const t of tries) {
    const x = Math.max(8, Math.min(W - pw - 8, t.x)), y = Math.max(8, Math.min(H - ph - 8, t.y));
    let cover = 0;
    for (const r of rects) {
      const ox = Math.min(x + pw, r.right) - Math.max(x, r.left), oy = Math.min(y + ph, r.bottom) - Math.max(y, r.top);
      if (ox > 0 && oy > 0) cover += ox * oy;
    }
    const sc = cover + Math.hypot(x + pw / 2 - at.x, y + ph / 2 - at.y) * 0.5;
    if (sc < score) {
      score = sc;
      best = { x, y };
    }
  }
  return best;
}

/** Shortest flight (ms). */
const FLIGHT_MIN = 850;
/** Perched: what she sits on moving less than this a frame she rides with (a scroll), more than PERCH_HOP she hops after (px). */
const PERCH_RIDE = 40, PERCH_HOP = 90;

// A cubic bezier
/** After the orb settles, she beams in this much later (ms): the moth first. */
const ARRIVE_AFTER = 450;

const bez = (a: number, b: number, c: number, d: number, t: number) => {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
};

export default function SiteCor() {
  const playing = useSurveyStore((s) => s.isGameActive);
  // She comes once the orb has docked and settled, just after the moth (owner, 2026-12-09)
  const docked = useOpening((s) => s.settled);
  const section = useSectionStore((s) => s.section);
  const stop = useCorSite((s) => s.stop);
  const active = docked && !playing;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const plateRef = useRef<HTMLDivElement>(null);
  const leaderRef = useRef<SVGPathElement>(null);
  useProjectedLine(leaderRef, active);
  const [say, setSay] = useState<Say | null>(null);
  const [said, setSaid] = useState("");
  const [typed, setTyped] = useState({ key: -1, n: 0 });
  if (say && say.text !== said) setSaid(say.text);
  // Her line goes when she leaves, and a tour's line when the tour ends (set while rendering, not in an effect)
  const [was, setWas] = useState({ active, stop });
  if (was.active !== active || was.stop !== stop) {
    setWas({ active, stop });
    if (!active) setSay(null);
    else if (stop === null && say?.tour) setSay(null);
  }

  // Her body and plans, outside React (one rAF loop)
  const me = useRef({
    pos: { x: -999, y: -999 } as Pt,
    vel: { x: 0, y: 0 } as Pt,
    anim: createMothAnimator(Math.PI / 2),
    /** Her arrival (fx/beam "in"), and whether she's whole. */
    beam: null as Beam | null,
    arrived: false,
    /**
     * A flight: from `a` to `to` along a cubic whose handles sit at fixed
     * offsets from its ends (o1 off the start, o2 off the end), so when
     * she's flying to a perch (`track`) the end can follow it as the page
     * moves (a list opening or closing) and the curve keeps its shape.
     */
    flight: null as null | { a: Pt; to: Pt; o1: Pt; o2: Pt; track?: Perch; t0: number; dur: number; then: () => void },
    perch: null as Perch | null,
    loop: null as null | { c: Pt; t0: number; r: number; then: () => void },
    idleAt: 0,
    drop: newDropoutClock(0),
    sayKey: 0,
    /** Sections whose landing line she's said this visit. */
    said: new Set<string>(),
    plateAt: null as Pt | null,
    plateFor: { x: 0, y: 0 } as Pt,
    plateCheck: 0,
    span: 52,
  });

  // ── Moves ──────────────────────────────────────────────────────────────
  /**
   * Fly to `to` (following `track` if given). The path: up off where she is,
   * over, and down onto it, like a butterfly hopping between flowers; the
   * lift grows with the distance (a short hop still clears the row she's
   * on), long flights bend to one side. Never under FLIGHT_MIN, so even a
   * hop to the next row reads as flying.
   */
  const flyTo = (to: Pt, then: () => void, track?: Perch) => {
    const m = me.current;
    m.perch = null;
    m.loop = null;
    if (prefersReducedMotion()) {
      m.pos = { ...to };
      m.flight = null;
      then();
      return;
    }
    const a = { ...m.pos }, dx = to.x - a.x, dy = to.y - a.y, d = Math.hypot(dx, dy);
    const lift = Math.max(48, Math.min(170, d * 0.4));
    const side = d > 200 ? rand(-0.25, 0.25) * d : rand(-0.15, 0.15) * d; // the flight varies
    const nx = -dy / (d || 1), ny = dx / (d || 1);
    const o1 = { x: dx * 0.15 + nx * side, y: dy * 0.15 + ny * side - lift };
    const o2 = { x: -dx * 0.15 + nx * side * 0.5, y: -dy * 0.15 + ny * side * 0.5 - lift * 0.9 };
    m.flight = { a, to: { ...to }, o1, o2, track, t0: performance.now(), dur: Math.min(2400, Math.max(FLIGHT_MIN, d / 0.42 + 300)), then };
  };

  const landOn = (el: Element, then?: () => void, corner?: Corner) => {
    const p: Perch = { el, fx: corner ? 0 : rand(0.3, 0.7), corner };
    const at = perchPoint(p, me.current.span);
    if (!at) return false;
    flyTo(at, () => {
      me.current.perch = p;
      then?.();
    }, p);
    return true;
  };

  const speak = (text: string, tour: boolean) => {
    if (!text) return;
    me.current.sayKey += 1;
    playCue("cor.say");
    setSay({ key: me.current.sayKey, text, tour });
  };

  // A spot in the section showing: land, pulse, speak its line if any, once
  // a visit per section (a tap of ? steps through the entries and calls her
  // each time; the line isn't said again). Hushed, she only speaks when called.
  const goSpot = (called = false) => {
    const section = useSectionStore.getState().section;
    const spots = SPOTS[section] ?? [];
    const talk = (called || !useCorMenu.getState().hushed) && !me.current.said.has(section);
    for (const s of spots) {
      const el = find(s.target);
      const land = () => {
        pulse();
        if (talk && s.line) {
          me.current.said.add(section);
          speak(s.line, false);
        }
      };
      if (el && landOn(el, land, s.side ? "side" : undefined)) return true;
    }
    return false;
  };

  // Idles every 8–20 s: loop 40 · rest on a corner 35 · visit the moth 25
  const idle = () => {
    const m = me.current;
    const roll = Math.random();
    const phone = window.innerWidth < 600;
    if (roll < 0.4 && !phone) {
      const c = { x: m.pos.x + rand(-40, 40), y: m.pos.y - 70 };
      const back = m.perch;
      m.perch = null;
      m.loop = { c, t0: performance.now(), r: 55, then: () => (back ? landOn(back.el, undefined, back.corner) : goSpot()) };
    } else if (roll < 0.75 && !phone) {
      const frames = Array.from(document.querySelectorAll("[data-tick]")).map((t) => t.parentElement).filter(visible);
      const f = frames[Math.floor(Math.random() * frames.length)];
      if (!f || !landOn(f, undefined, Math.random() < 0.5 ? "left" : "right")) goSpot();
    } else {
      const orb = find("[data-cor-spot=orb]");
      if (orb) landOn(orb);
    }
  };

  // ── Arrive: spark out of the orb, then the tour (once) or a spot ─────────
  useEffect(() => {
    if (!active) {
      me.current.pos = { x: -999, y: -999 };
      me.current.beam = null;
      me.current.arrived = false;
      me.current.flight = null;
      me.current.perch = null;
      return;
    }
    // She beams in just off the orb's upper left (fx/beam, as the moth does), a beat after him, and
    // flies off once she's whole
    const o = orbCenter();
    me.current.pos = { x: o.x - o.r * 0.9, y: o.y - o.r * 1.15 };
    me.current.beam = null;
    me.current.idleAt = performance.now() + rand(8000, 20000);
    const b = window.setTimeout(() => {
      me.current.beam = startBeam("in", 0, 0, performance.now() / 1000, prefersReducedMotion());
      playCue("beam.built", { delay: BEAM_TIME });
    }, ARRIVE_AFTER);
    const t = window.setTimeout(() => {
      // A tour still under way picks up at its stop (the tour effect lands her there)
      if (useCorSite.getState().stop !== null) return;
      if (!tourDone() && tourStops().length) useCorSite.getState().start();
      else goSpot();
    }, ARRIVE_AFTER + BEAM_TIME * 1000 + 300);
    return () => { clearTimeout(b); clearTimeout(t); };
    // goSpot reads live state; it only runs on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // The tour: each stop, its section, her landing and line
  useEffect(() => {
    if (!active || stop === null) return;
    const s = tourStops()[stop];
    if (!s) return;
    if (s.section && useSectionStore.getState().section !== s.section) goToSection(s.section);
    // Give a new section's windows time to be rewritten before landing
    const t = window.setTimeout(() => {
      const el = find(s.target);
      const line = lineOrMarker(s.id, s.line);
      if (!el || !landOn(el, () => speak(line, true))) speak(line, true);
    }, s.section ? 900 : 50);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, stop]);

  // A tap of the orb's ? calls her to what matters here (the tour has its own NEXT)
  const summons = useCorMenu((s) => s.summons);
  useEffect(() => {
    if (!active || !summons || useCorSite.getState().stop !== null) return;
    goSpot(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summons]);

  // A section change outside the tour sends her to what matters there
  useEffect(() => {
    if (!active || useCorSite.getState().stop !== null) return;
    const t = window.setTimeout(goSpot, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section]);

  // Her plate goes after 4–9 s by length (the tour's waits for NEXT)
  useEffect(() => {
    if (!say || say.tour) return;
    const t = window.setTimeout(() => setSay(null), Math.min(9000, Math.max(4000, say.text.length * 60)));
    return () => clearTimeout(t);
  }, [say]);

  // The typewriter (calm: whole)
  const n = !say ? 0 : prefersReducedMotion() ? say.text.length : typed.key === say.key ? typed.n : 0;
  useEffect(() => {
    if (!say || prefersReducedMotion()) return;
    const id = window.setInterval(() => {
      setTyped((t) => {
        const cur = t.key === say.key ? t.n : 0;
        if (cur >= say.text.length) {
          clearInterval(id);
          return t;
        }
        return { key: say.key, n: cur + 1 };
      });
    }, 1000 / TYPE_RATE);
    return () => clearInterval(id);
  }, [say]);

  // ── The loop: move, draw, place the plate and its leader ──────────────
  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let raf = 0, last = performance.now();
    const m = me.current;
    // Her plate's size from a ResizeObserver (re-pointed when a new line's plate mounts),
    // and the leader's opacity written only when it changes: no forced layout each frame
    let plateEl: HTMLElement | null = null, leaderShown = "";
    const plateSize = { w: 0, h: 0 };
    const ro = new ResizeObserver(() => {
      if (plateEl) { plateSize.w = plateEl.offsetWidth; plateSize.h = plateEl.offsetHeight; }
    });
    const showLeader = (el: SVGPathElement, v: string) => { if (v !== leaderShown) { leaderShown = v; el.style.opacity = v; } };

    const frame = (now: number) => {
      // The frame's timestamp can be earlier than `last` (set from performance.now()): never step backwards
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
      last = now;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = window.innerWidth, H = window.innerHeight;
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
      }
      m.span = W < 600 ? 40 : 52;
      const prev = { ...m.pos };

      if (m.flight) {
        const f = m.flight, t = Math.min(1, (now - f.t0) / f.dur);
        // Flying to a perch: aim where it is now (the page may be moving under her)
        if (f.track) {
          const at = perchPoint(f.track, m.span, false);
          if (at) f.to = at;
        }
        const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; // ease in-out
        const a = f.a, d = f.to;
        const b = { x: a.x + f.o1.x, y: a.y + f.o1.y }, c = { x: d.x + f.o2.x, y: d.y + f.o2.y };
        m.pos = { x: bez(a.x, b.x, c.x, d.x, e), y: bez(a.y, b.y, c.y, d.y, e) };
        if (t >= 1) {
          m.flight = null;
          f.then();
        }
      } else if (m.loop) {
        const l = m.loop, t = (now - l.t0) / 1800;
        const ang = Math.PI / 2 + t * Math.PI * 2;
        m.pos = { x: l.c.x + Math.cos(ang) * l.r, y: l.c.y + Math.sin(ang) * l.r * 0.7 + l.r * 0.7 };
        if (t >= 1) {
          const then = l.then;
          m.loop = null;
          then();
        }
      } else if (m.perch) {
        // Followed every frame (it scrolls); its visibility style checked with the plate's, twice a second
        const at = perchPoint(m.perch, m.span, now - m.plateCheck > 500);
        if (at) {
          // What she sits on moved: a scroll she rides; a jump (a list opening
          // or closing under her) she hops after; in between she glides there
          const gap = Math.hypot(at.x - m.pos.x, at.y - m.pos.y);
          if (gap > PERCH_HOP && !prefersReducedMotion()) {
            const p = m.perch;
            flyTo(at, () => { me.current.perch = p; }, p);
          } else if (gap > PERCH_RIDE && !prefersReducedMotion()) {
            const k = 1 - Math.exp(-dt * 14);
            m.pos = { x: m.pos.x + (at.x - m.pos.x) * k, y: m.pos.y + (at.y - m.pos.y) * k };
          } else m.pos = at;
        } else {
          m.perch = null; // what she sat on is gone: somewhere else
          if (!goSpot()) { const o = orbCenter(); flyTo({ x: o.x, y: o.y - o.r }, () => {}); }
        }
      }

      // Idles (not on the tour, not while speaking; calm: none)
      if (now > m.idleAt && !m.flight && !m.loop && useCorSite.getState().stop === null && !prefersReducedMotion()) {
        m.idleAt = now + rand(8000, 20000);
        idle();
      }

      // Wings: from her motion (world y is up)
      m.vel = { x: (m.pos.x - prev.x) / Math.max(dt, 1e-3), y: (m.pos.y - prev.y) / Math.max(dt, 1e-3) };
      const sp = Math.hypot(m.vel.x, m.vel.y);
      const perched = !!m.perch && !m.flight && !m.loop;
      stepMothAnimator(m.anim, dt, {
        vx: m.vel.x, vy: -m.vel.y, thrusting: sp > 20, boosting: false, speed01: Math.min(1, sp / 600),
        perched, face: perched ? Math.PI / 2 : undefined,
      }, { beatRate: 1.6, glide: 0.4 });

      // Draw her, projected from the orb like all the overlay
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const o = orbCenter(), still = prefersReducedMotion(), time = now / 1000;
      const far = Math.hypot(m.pos.x - o.x, m.pos.y - o.y) / (Math.hypot(W, H) || 1);
      // As much of her as has beamed in (nothing before her beam starts), and its bits
      const built = m.beam ? mothBuilt(m.beam, now / 1000) : m.arrived ? 1 : 0;
      drawBuilt(ctx, built, m.pos.x, m.pos.y, m.span * 2, still, () => drawFireButterfly(ctx, m.pos.x, m.pos.y, m.span, mothPose(m.anim), { time, intensity: perched ? 0.45 : 1 }, {
        ox: o.x, oy: o.y, pulseR: pulseRadius(now), time, still,
        amp: 0.5 + 2 * Math.min(1, far), ...dropoutWing(m.drop, time, still),
      }));
      if (m.beam) {
        if (beamRunning(m.beam, now / 1000)) drawBeam(ctx, m.beam, m.pos.x, m.pos.y, now / 1000);
        else { m.beam = null; m.arrived = true; }
      }

      // Her plate: beside her, where it covers the least (never what she sits on)
      const plate = plateRef.current, leader = leaderRef.current;
      if (plate) {
        if (plate !== plateEl) {
          ro.disconnect();
          plateEl = plate;
          plateSize.w = plate.offsetWidth; plateSize.h = plate.offsetHeight;
          ro.observe(plate);
        }
        const pw = plateSize.w, ph = plateSize.h;
        const moved = !m.plateAt || Math.hypot(m.pos.x - m.plateFor.x, m.pos.y - m.plateFor.y) > 6;
        if (moved || now - m.plateCheck > 500) {
          m.plateAt = placePlate(m.pos, pw, ph, W, H, plate);
          m.plateFor = { ...m.pos };
          m.plateCheck = now;
        }
        const { x, y } = m.plateAt ?? { x: -999, y: -999 };
        plate.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        if (leader) {
          const a = anchorOn(new DOMRect(x, y, pw, ph), m.pos);
          leader.setAttribute("d", leaderPath(a, m.pos));
          showLeader(leader, "1");
        }
      } else if (leader) showLeader(leader, "0");

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
    // the loop reads live state through refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  if (!active) return null;
  const tour = useCorSite.getState();
  const last = stop !== null && stop >= tourStops().length - 1;

  return (
    <div className="pointer-events-none fixed inset-0 z-50">
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 size-full" />
      {/* The one live region: her whole line, once */}
      <p className="sr-only" aria-live="polite">{said}</p>
      <svg aria-hidden="true" className="projected absolute inset-0 size-full overflow-visible">
        <path ref={leaderRef} fill="none" strokeWidth={1} className="proj-line stroke-signal/80" style={{ opacity: 0 }} />
      </svg>
      <AnimatePresence>
        {say && (
          <motion.div
            key={say.key}
            ref={plateRef}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: DUR.base, ease: EASE.enter } }}
            exit={{ opacity: 0, transition: { duration: DUR.fast, ease: EASE.exit } }}
            className={`absolute top-0 left-0 w-[min(300px,72vw)] will-change-transform ${say.tour ? "pointer-events-auto" : ""}`}
            style={{ transform: "translate3d(-999px,-999px,0)" }}
          >
            <Plate variant="reading" alive={n < say.text.length} className="flex flex-col gap-2">
              <div aria-hidden="true" className="flex items-center gap-2">
                <span className="size-1.5 rounded-full bg-signal" />
                <span className="font-mono text-micro uppercase tracking-spaced text-signal">C.O.R</span>
              </div>
              <p aria-hidden="true" className="text-body leading-snug text-text">
                {say.text.slice(0, n)}
                <span className="invisible">{say.text.slice(n)}</span>
              </p>
              {say.tour && (
                <div className="flex justify-end gap-2">
                  {!last && (
                    <Button size="sm" onClick={tour.end}>
                      Skip tour
                    </Button>
                  )}
                  <Button size="sm" variant="action" onClick={tour.next}>
                    Next
                  </Button>
                </div>
              )}
            </Plate>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

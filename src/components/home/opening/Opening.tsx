"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/shared/ui/Button";
import { prefersReducedMotion } from "@/components/shared/lib/motion";
import { useMedia } from "@/components/shared/lib/useMedia";
import { PULSE_SPEED, pulse, rectDistance } from "@/components/shared/lib/projection";
import { useOpening } from "./openingStore";
import Bumper from "./Bumper";

/** After the site is ready to show and the bumper has played, the orb holds this much longer (ms). */
const HOLD_AFTER_READY = 700;
/** The longest the orb waits for the sky once the bumper has played (ms): then it docks anyway, the sky coming in behind its cover. */
const SKY_WAIT = 12000;

/** Can this browser draw the sky at all? */
function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    return false;
  }
}

// A screen flickering on (ends on the element's own opacity)
const FLICKER: Keyframe[] = [
  { opacity: 0 },
  { opacity: 0.6, offset: 0.18 },
  { opacity: 0.1, offset: 0.3 },
  { opacity: 0.85, offset: 0.5 },
  { opacity: 0.3, offset: 0.62 },
  {},
];

/**
 * Space turns on: every [data-draw-in]
 * part of the site flickers on as the pulse from the orb reaches it, nearest
 * first. Calm: everything fades in together.
 */
/**
 * The sky's cover flickers off. The Scene calls it once space is on and the
 * sky has drawn, in whichever order those come (SKIP › can beat the sky's
 * load, even its mount).
 */
export function coverOff(cover: HTMLElement) {
  const calm = prefersReducedMotion();
  const a = cover.animate(
    calm ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1 }, { opacity: 0.3, offset: 0.2 }, { opacity: 0.85, offset: 0.35 }, { opacity: 0.1, offset: 0.6 }, { opacity: 0.5, offset: 0.75 }, { opacity: 0 }],
    { duration: calm ? 300 : 900, easing: "linear", fill: "forwards" },
  );
  a.onfinish = () => (cover.style.display = "none");
}

function spaceOn() {
  const root = document.documentElement;
  const calm = prefersReducedMotion();
  const parts = Array.from(document.querySelectorAll<HTMLElement>("[data-draw-in]"));
  for (const el of parts) el.style.opacity = "0";
  root.removeAttribute("data-opening");

  // The UI after the sky: a beat, then the ring from the orb draws it in
  const start = calm ? 150 : 600;
  window.setTimeout(() => {
    pulse();
    for (const el of parts) {
      const at = calm ? 0 : rectDistance(el.getBoundingClientRect()) / PULSE_SPEED;
      window.setTimeout(() => {
        el.style.opacity = "";
        el.animate(calm ? [{ opacity: 0 }, {}] : FLICKER, { duration: calm ? 300 : 420, easing: "linear" });
      }, at);
    }
  }, start);
}

/**
 * The Opening's clock: the bumper plays (its eye opens on the orb), and the
 * orb holds until the site is ready to show (fonts, the sky's first frames;
 * the section's content is already there), then a beat more, then docks.
 * SKIP › and Esc dock at once. Calm: no bumper, the orb waits in its corner.
 */
export default function Opening() {
  const phase = useOpening((s) => s.phase);
  const skyReady = useOpening((s) => s.skyReady);
  const bumped = useOpening((s) => s.bumped);
  const dock = useOpening((s) => s.dock);
  const noSky = useOpening((s) => s.noSky);
  // SSR-safe (false on the server and at hydration): framer's hook reads the
  // real preference on the first client render, a hydration mismatch (Codex's audit)
  const calm = useMedia("(prefers-reduced-motion: reduce)");
  const [waitedOut, setWaitedOut] = useState(false);

  // Calm: no bumper to wait for
  useEffect(() => {
    if (calm) { useOpening.getState().setBumped(); useOpening.getState().openOrb(); }
  }, [calm]);

  // No WebGL: the sky never comes, so don't wait for it
  useEffect(() => {
    if (!hasWebGL()) useOpening.getState().setNoSky();
  }, []);

  // Bumped, and the sky still not there after SKY_WAIT: dock anyway
  useEffect(() => {
    if (phase !== "transmitter" || !bumped || skyReady) return;
    const t = window.setTimeout(() => setWaitedOut(true), SKY_WAIT);
    return () => clearTimeout(t);
  }, [phase, bumped, skyReady]);

  // Bumped and ready (or no sky to wait for) → a beat → dock
  useEffect(() => {
    if (phase !== "transmitter" || !bumped || !(skyReady || noSky || waitedOut)) return;
    let t = 0;
    let gone = false;
    document.fonts.ready.then(() => {
      if (!gone) t = window.setTimeout(dock, HOLD_AFTER_READY);
    });
    return () => {
      gone = true;
      clearTimeout(t);
    };
  }, [phase, skyReady, noSky, waitedOut, bumped, dock]);

  // Esc skips
  useEffect(() => {
    if (phase !== "transmitter") return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && dock();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, dock]);

  // Docked: space on; once the orb is at rest in its corner (its move is --duration-scene), it's settled
  useEffect(() => {
    if (phase !== "docked") return;
    spaceOn();
    const t = window.setTimeout(useOpening.getState().settle, prefersReducedMotion() ? 0 : 1050);
    return () => clearTimeout(t);
  }, [phase]);

  if (phase !== "transmitter") return null;
  return (
    <>
      {!calm && <Bumper />}
      {/* Bottom-centre: clear of the transmitter, centred or (calm) waiting in its corner */}
      <div className="pointer-events-auto fixed bottom-3 left-1/2 z-[60] -translate-x-1/2 tablet:bottom-6 desktop:bottom-12">
        <Button size="sm" onClick={dock}>
          Skip <span aria-hidden="true">›</span>
        </Button>
      </div>
    </>
  );
}

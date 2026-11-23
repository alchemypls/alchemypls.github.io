"use client";

import { animate, motion, useMotionValue, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef } from "react";

import StarRail from "@/components/shared/ui/containers/clear/NavBar";
import InfoBar from "./InfoBar";
import ContentOrb from "./Orb";
import ContentLayout from "./Layout";
import Comms from "./Comms";
import { useSurveyStore } from "@/store/surveyStore";
import { DUR, EASE } from "@/components/shared/lib/motion";
import { getSectionContent } from "@/components/home/pages";
import { SECTIONS, sectionIndex } from "@/components/home/sections";
import { goToSection, stepSection, useHashSection, useSectionStore } from "@/components/home/sectionNav";

/** Can `el` (or a scroll box above it, up to the page) still scroll in direction `dy`? */
function canScroll(el: EventTarget | null, dy: number): boolean {
  if (!(el instanceof Element)) return false;
  for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
    const oy = getComputedStyle(n).overflowY;
    if ((oy === "auto" || oy === "scroll") && n.scrollHeight > n.clientHeight + 1) {
      if (dy > 0 && n.scrollTop + n.clientHeight < n.scrollHeight - 1) return true;
      if (dy < 0 && n.scrollTop > 0) return true;
    }
  }
  return false;
}

/**
 * Keys that belong to whatever has focus, not to section stepping: fields;
 * arrows in the rail and the lists; a focused panel that can still scroll
 * that way (like the wheel).
 */
function ownsKeys(t: EventTarget | null, key: string, dy: number): boolean {
  const el = t instanceof HTMLElement ? t : null;
  if (!el) return false;
  if (el.closest("input, textarea, select, [contenteditable]")) return true;
  if (key.startsWith("Arrow") && el.closest("[role=tablist], [aria-expanded]")) return true;
  return el.matches("[data-scroll]") && canScroll(el, dy);
}

/**
 * The home shell (Shell & Navigation): rail + comms on top, the content
 * column, the info readout bottom-left, the orb bottom-right. The section is
 * the URL hash; rail, keys, a wheel / swipe step (one per gesture, then quiet
 * for a scene's length) and the orb all move it. Launching the game fades the
 * whole shell out over DUR.scene (calm: DUR.base); Disengage brings it back.
 */
export default function OrreryNavigation({ hidden = false }: { hidden?: boolean }) {
  useHashSection();
  const activeSection = useSectionStore((s) => s.section);
  const isGameActive = useSurveyStore((s) => s.isGameActive);
  const calm = useReducedMotion();

  // The orb's dial follows the section (0 → 1 across the six)
  const dial = useMotionValue(sectionIndex(activeSection) / (SECTIONS.length - 1));
  useEffect(() => {
    const to = sectionIndex(activeSection) / (SECTIONS.length - 1);
    const a = animate(dial, to, { duration: calm ? 0 : DUR.scene, ease: EASE.standard });
    return () => a.stop();
  }, [activeSection, dial, calm]);

  // One step per gesture, then ignore input until it settles
  const quietUntil = useRef(0);
  const lastWheel = useRef(0);
  const step = useCallback((delta: number) => {
    const now = performance.now();
    if (now < quietUntil.current) return;
    quietUntil.current = now + DUR.scene * 1000;
    stepSection(delta);
  }, []);

  useEffect(() => {
    if (isGameActive) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const next = ["ArrowDown", "ArrowRight", "PageDown"].includes(e.key);
      const prev = ["ArrowUp", "ArrowLeft", "PageUp"].includes(e.key);
      if ((!next && !prev) || ownsKeys(e.target, e.key, next ? 1 : -1)) return;
      e.preventDefault();
      stepSection(next ? 1 : -1);
    };
    const onWheel = (e: WheelEvent) => {
      const now = performance.now();
      const sameFlick = now - lastWheel.current < 150; // trackpad inertia keeps firing
      lastWheel.current = now;
      if (Math.abs(e.deltaY) < 4 || canScroll(e.target, e.deltaY)) return;
      // A flick that's still going after its step stays quiet, however long it lasts
      if (sameFlick && quietUntil.current > 0 && now < quietUntil.current + 150) {
        quietUntil.current = Math.max(quietUntil.current, now);
        return;
      }
      step(e.deltaY > 0 ? 1 : -1);
    };
    let touch: { y: number; t: EventTarget | null } | null = null;
    const onTouchStart = (e: TouchEvent) => {
      touch = { y: e.touches[0].clientY, t: e.target };
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (!touch) return;
      const dy = touch.y - e.changedTouches[0].clientY; // swipe up = next
      const from = touch.t;
      touch = null;
      if (Math.abs(dy) < 50 || canScroll(from, dy)) return;
      step(dy > 0 ? 1 : -1);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [isGameActive, step]);

  // The orb's dial: dragging points at a section
  const handleScrollTo = useCallback((progress: number) => {
    const s = SECTIONS[Math.round(progress * (SECTIONS.length - 1))];
    if (s) goToSection(s.id);
  }, []);

  const orbContent = getSectionContent(activeSection).orbContent;

  return (
    <motion.div
      className="absolute inset-0 z-50 pointer-events-none"
      initial={false}
      animate={{ opacity: hidden ? 0 : 1 }}
      transition={{ duration: calm ? DUR.base : DUR.scene, ease: hidden ? EASE.exit : EASE.enter }}
      inert={hidden}
      aria-hidden={hidden || undefined}
    >
      <StarRail activeSection={activeSection} />
      <Comms />
      <ContentLayout activeSection={activeSection} />
      <InfoBar activeSection={activeSection} orbContent={orbContent} />
      <ContentOrb activeSection={activeSection} scrollProgress={dial} onScrollTo={handleScrollTo} />
    </motion.div>
  );
}

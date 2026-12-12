"use client";

import type { ReactNode } from "react";
import { useMedia } from "@/components/shared/lib/useMedia";

/**
 * The Play page's quick guide: the loop in four steps (fly, latch & wrap, on
 * to the next, let go), worded for the device: touch (the right half steers,
 * the Silk button) or keys and mouse. Copy: the sheet, Content · Copy (drafts
 * on Review, 2026-12-12). Phone: a list; from desktop: four across.
 */

const S = "var(--color-signal)";
const G = "var(--color-gold)";
const F = "var(--color-flame)";
const T = "var(--color-text)";

/** Touch: the right half of the screen steers; the stick's ring and nub. */
function IconFlyTouch() {
  return (
    <svg aria-hidden="true" viewBox="0 0 56 56" className="size-12 shrink-0 tablet:size-14">
      <rect x="28" y="2" width="26" height="52" rx="3" fill={S} fillOpacity=".08" stroke={S} strokeOpacity=".5" strokeDasharray="3 3" />
      <circle cx="41" cy="34" r="9" fill="none" stroke={S} strokeOpacity=".6" />
      <circle cx="45" cy="28" r="4" fill={G} fillOpacity=".85" />
      <path d="M8 38 C 12 26, 18 20, 24 16" fill="none" stroke={T} strokeWidth="1.5" strokeDasharray="2 3" />
      <path d="M24 16 l-6 1 M24 16 l-2 6" stroke={T} strokeWidth="1.5" fill="none" />
    </svg>
  );
}

/** Keys: W A S D and Shift. */
function IconFlyKeys() {
  return (
    <svg aria-hidden="true" viewBox="0 0 72 48" className="h-12 w-[72px] shrink-0 tablet:h-14 tablet:w-[84px]">
      <g fill="none" stroke={S} strokeOpacity=".8">
        <rect x="14" y="2" width="14" height="14" rx="2" />
        <rect x="0" y="18" width="14" height="14" rx="2" />
        <rect x="14" y="18" width="14" height="14" rx="2" />
        <rect x="28" y="18" width="14" height="14" rx="2" />
      </g>
      <g fontFamily="var(--font-mono)" fontSize="8" fill={T} textAnchor="middle">
        <text x="21" y="12">W</text>
        <text x="7" y="28">A</text>
        <text x="21" y="28">S</text>
        <text x="35" y="28">D</text>
      </g>
      <rect x="0" y="36" width="42" height="11" rx="2" fill="none" stroke={F} strokeOpacity=".8" />
      <text x="21" y="44" fontFamily="var(--font-mono)" fontSize="7" fill={F} textAnchor="middle">SHIFT</text>
      <path d="M50 30 C 56 20, 62 14, 70 8" fill="none" stroke={G} strokeWidth="1.5" strokeDasharray="2 3" />
    </svg>
  );
}

/** The silk shoots to a star and wraps it. */
function IconWrap() {
  return (
    <svg aria-hidden="true" viewBox="0 0 56 56" className="size-12 shrink-0 tablet:size-14">
      <circle cx="30" cy="26" r="6" fill={T} />
      <circle cx="30" cy="26" r="15" fill="none" stroke={G} strokeWidth="1.4" strokeDasharray="3 2" />
      <path d="M45 26 a15 15 0 0 1 -3 9" fill="none" stroke={G} strokeWidth="1.4" />
      <path d="M42 35 l-1 -5 M42 35 l-5 -1" stroke={G} strokeWidth="1.4" fill="none" />
      <circle cx="10" cy="48" r="3" fill={S} />
      <path d="M10 48 L24 31" stroke={G} strokeOpacity=".7" strokeWidth="1" />
    </svg>
  );
}

/** Tied stars joined, the next one waiting. */
function IconNext() {
  return (
    <svg aria-hidden="true" viewBox="0 0 56 56" className="size-12 shrink-0 tablet:size-14">
      <circle cx="10" cy="42" r="4" fill={T} />
      <circle cx="10" cy="42" r="8" fill="none" stroke={G} strokeWidth="1.2" />
      <circle cx="28" cy="14" r="4" fill={T} />
      <circle cx="28" cy="14" r="8" fill="none" stroke={G} strokeWidth="1.2" />
      <circle cx="47" cy="40" r="4" fill={T} opacity=".8" />
      <circle cx="47" cy="40" r="8" fill="none" stroke={G} strokeOpacity=".6" strokeWidth="1.2" strokeDasharray="2 2" />
      <path d="M14 35 L24 21 M33 20 L43 33" stroke={G} strokeWidth="1.2" />
      <path d="M43 33 l-1 -5 M43 33 l-5 0" stroke={G} strokeWidth="1.2" fill="none" />
    </svg>
  );
}

/** Swing round a star, let go, fling off. */
function IconSling() {
  return (
    <svg aria-hidden="true" viewBox="0 0 56 56" className="size-12 shrink-0 tablet:size-14">
      <circle cx="20" cy="34" r="8" fill={F} fillOpacity=".25" stroke={F} />
      <path d="M20 22 A12 12 0 1 1 9 38" fill="none" stroke={T} strokeWidth="1.4" strokeDasharray="2 3" />
      <path d="M30 26 L50 8" stroke={G} strokeWidth="2" />
      <path d="M50 8 l-7 1 M50 8 l-1 7" stroke={G} strokeWidth="2" fill="none" />
    </svg>
  );
}

interface Step {
  title: string;
  icon: ReactNode;
  touch: string;
  keys: string;
}

// Drafts (sheet, Content · Copy, Review): the owner's wording replaces these
const STEPS: Step[] = [
  {
    title: "Fly",
    icon: null, // per device, below
    touch: "Drag anywhere on the right side. Push to the orb's rim to boost.",
    keys: "WASD or the arrows to fly. Hold Shift to boost.",
  },
  {
    title: "Latch & wrap",
    icon: <IconWrap />,
    touch: "Near a star, tap Silk. Circle the star to wrap the silk round it.",
    keys: "Near a star, click or press Space. Circle the star to wrap the silk round it.",
  },
  {
    title: "On to the next",
    icon: <IconNext />,
    touch: "Fly to the next star in its constellation and wrap that too. Tie them all: fireworks!",
    keys: "Fly to the next star in its constellation and wrap that too. Tie them all: fireworks!",
  },
  {
    title: "Let go",
    icon: <IconSling />,
    touch: "Hold Silk while you swing. Release it to slingshot off with a boost.",
    keys: "Hold click or Space while you swing. Let go to slingshot off with a boost.",
  },
];

const STUCK = {
  touch: "Stuck? Hold C.O.R's button and pick Hint.",
  keys: "Stuck? Press C and C.O.R points you to the next constellation.",
};

export function HowToPlay() {
  // Keys and mouse where there's a fine pointer; touch wording otherwise
  const keys = useMedia("(any-pointer: fine)");
  const mode = keys ? "keys" : "touch";

  return (
    <>
      <ol className="grid gap-2 desktop:grid-cols-4 desktop:gap-3">
        {STEPS.map((s, i) => (
          <li
            key={s.title}
            className="flex items-center gap-3 border border-signal/35 bg-void/40 px-3 py-2 desktop:flex-col desktop:items-start desktop:gap-2 desktop:p-3"
          >
            {i === 0 ? (keys ? <IconFlyKeys /> : <IconFlyTouch />) : s.icon}
            <div className="flex flex-col gap-0.5">
              <span className="font-display text-lead font-bold uppercase tracking-wide text-gold tablet:text-title">
                {i + 1} · {s.title}
              </span>
              <span className="text-small leading-snug text-text-muted tablet:text-body">{s[mode]}</span>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-small text-text-faint tablet:text-body">{STUCK[mode]}</p>
    </>
  );
}

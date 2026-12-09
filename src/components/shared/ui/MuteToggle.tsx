"use client";

import { cn } from "@/components/shared/lib/utils";
import { useSound } from "@/components/shared/lib/sound";

/**
 * Mute, on the site and in the game (owner, 2026-12-09: "a note crossed out
 * icon below the disengage/links button, with a checkbox for mute"). A real
 * checkbox: checked = muted. The same mute as C.O.R's menu (useSound); her
 * menu's Mute also hushes her, this one only stops the sound.
 */
export function MuteToggle({ className }: { className?: string }) {
  const muted = useSound((s) => s.muted);
  return (
    <label
      className={cn(
        "projected relative inline-flex h-6 w-fit cursor-pointer select-none items-center gap-2 border border-signal/40 px-2 text-text-muted",
        "transition-[color,border-color] duration-(--duration-fast) ease-(--ease-standard) hover:border-signal/80 hover:text-text",
        "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-signal",
        // 44px hit area on touch (Accessibility)
        "pointer-coarse:before:absolute pointer-coarse:before:-inset-x-1 pointer-coarse:before:-inset-y-[10px] pointer-coarse:before:content-['']",
        className,
      )}
    >
      <input
        type="checkbox"
        checked={muted}
        onChange={() => useSound.getState().toggleMute()}
        className="size-3 cursor-pointer accent-gold"
      />
      <span className="sr-only">Mute sounds</span>
      <NoteOff />
    </label>
  );
}

/** An eighth note, crossed out (original drawing, currentColor). */
function NoteOff() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 12V3.5l5 1.5" />
      <ellipse cx="5.2" cy="12" rx="1.9" ry="1.5" fill="currentColor" stroke="none" />
      <path d="M2.5 2.5l11 11" />
    </svg>
  );
}

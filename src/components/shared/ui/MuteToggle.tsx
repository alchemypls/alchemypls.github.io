"use client";

import { cn } from "@/components/shared/lib/utils";
import { useSound } from "@/components/shared/lib/sound";

/**
 * Mute, on the site and in the game, under the links / Disengage (owner,
 * 2026-12-09: "make the icon the button… when it's muted it's crossed out,
 * no box, just the icon"). A toggle button (aria-pressed = muted). The same
 * mute as C.O.R's menu (useSound); her menu's Mute also hushes her, this one
 * only stops the sound.
 */
export function MuteToggle({ className }: { className?: string }) {
  const muted = useSound((s) => s.muted);
  return (
    <button
      type="button"
      aria-pressed={muted}
      aria-label="Mute sounds"
      title={muted ? "Sound off" : "Sound on"}
      onClick={() => useSound.getState().toggleMute()}
      className={cn(
        "projected relative inline-flex size-6 cursor-pointer items-center justify-center text-text-muted",
        "transition-colors duration-(--duration-fast) ease-(--ease-standard) hover:text-text",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal",
        // 44px hit area on touch (Accessibility)
        "pointer-coarse:before:absolute pointer-coarse:before:-inset-[10px] pointer-coarse:before:content-['']",
        className,
      )}
    >
      <Note crossed={muted} />
    </button>
  );
}

/** An eighth note, crossed out when muted (original drawing, currentColor). */
function Note({ crossed }: { crossed: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 12V3.5l5 1.5" />
      <ellipse cx="5.2" cy="12" rx="1.9" ry="1.5" fill="currentColor" stroke="none" />
      {crossed && <path d="M2.5 2.5l11 11" />}
    </svg>
  );
}

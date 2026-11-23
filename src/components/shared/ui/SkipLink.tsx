"use client";

/**
 * "Skip to content" (Accessibility): first in the body, hidden until focused.
 * The hash is the section, so it focuses <main id="content"> itself instead of
 * following #content.
 */
export function SkipLink() {
  return (
    <a
      href="#content"
      onClick={(e) => {
        const main = document.getElementById("content");
        if (!main) return;
        e.preventDefault();
        main.focus();
      }}
      className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:border focus:border-signal focus:bg-void focus:px-4 focus:py-2 focus:font-mono focus:text-micro focus:uppercase focus:tracking-wide focus:text-text focus:outline-2 focus:outline-offset-2 focus:outline-signal"
    >
      Skip to content
    </a>
  );
}

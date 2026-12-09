/**
 * C.O.R's button glyph (owner, 2026-12-09: a butterfly in profile in place
 * of the ?): wings up and back, panels cut out of them, antennae forward.
 * Drawn here, in currentColor, so it takes the button's colour and glow.
 */
export default function CorIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <g transform="translate(1.2 1)">
        <g fill="currentColor" fillRule="evenodd">
          <path d="M13.6 13.4C11 12.2 7.2 9.6 6.4 5.8C5.9 3.2 7.6 1.4 9.9 2.1C13.1 3.1 15.3 8.4 14.6 13Z M7.3 5.2a0.75 1.15 -35 1 0 1.5 0a0.75 1.15 -35 1 0 -1.5 0Z M8.4 3.2a0.7 0.95 -60 1 0 1.4 0a0.7 0.95 -60 1 0 -1.4 0Z M10.6 3.9a0.6 0.95 -20 1 0 1.2 0a0.6 0.95 -20 1 0 -1.2 0Z M9.6 7.4C10.3 6.2 11.6 6.1 12.3 7.4C13 8.8 13.4 10.6 13.4 11.9C12.1 11.1 10.3 9.6 9.6 7.4Z" />
          <path d="M12.9 14.5C10 13.7 6.6 13.8 4.9 15.2C3.8 16.2 4.4 17.6 5.7 17.5C4.6 18.1 3.4 18.7 2.4 19.2C3.6 19.5 5.2 19.2 6.4 18.6C6.6 19.3 7.3 19.5 8 19.1C9.9 18.1 11.6 16.6 12.9 15.4Z M5.4 15.8a0.6 0.6 0 1 0 1.2 0a0.6 0.6 0 1 0 -1.2 0Z M7.4 15.4C8.6 14.9 10.2 14.9 11.4 15.2C10.4 16.2 9 16.9 7.8 17.2C7.2 16.7 7 16 7.4 15.4Z" />
          <circle cx="15.5" cy="11.2" r="1" />
          <circle cx="18.6" cy="7.1" r="0.55" />
        </g>
        <g fill="none" stroke="currentColor" strokeLinecap="round">
          <path d="M11.2 17.2L15 12.2" strokeWidth={1.7} />
          <path d="M15.9 10.4C16.5 8.7 17.3 7.5 18.4 7.2" strokeWidth={0.7} />
        </g>
      </g>
    </svg>
  );
}

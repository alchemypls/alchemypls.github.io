"use client";

import { useId, useMemo } from "react";
import { hashSeed, mulberry32 } from "@/components/game/fx/util";
import { cn } from "@/components/shared/lib/utils";

interface ResponsiveSparklesProps {
  count?: number;
  className?: string;
}

export function ResponsiveSparkles({ count = 20, className }: ResponsiveSparklesProps) {
  // Pre-generate the maximum (40) once; `count` only slices them, so hovering
  // never restarts the twinkles already showing. Seeded from useId, so the
  // server and the browser draw the same sparkles (no hydration mismatch).
  const id = useId();
  const sparkles = useMemo(() => {
    const rand = mulberry32(hashSeed(id));
    return Array.from({ length: 40 }, () => ({
      left: `${rand() * 100}%`,
      top: `${rand() * 100}%`,
      size: 1 + rand() * 2, // 1px to 3px
      duration: 3 + rand() * 4,
      delay: rand() * 5,
    }));
  }, [id]);

  return (
    <div className={cn("overflow-hidden pointer-events-none", className)}>
      <style>{`
        @keyframes twinkle {
          0%, 100% { opacity: 0; transform: scale(0.5); }
          50% { opacity: 0.8; transform: scale(1); }
        }
        .animate-twinkle {
          animation: twinkle var(--duration, 4s) ease-in-out infinite both;
          animation-delay: var(--delay, 0s);
          will-change: transform, opacity;
        }
      `}</style>
      {sparkles.slice(0, count).map((s, i) => (
        <div
          key={`sparkle-${i}`}
          className="absolute rounded-full bg-white animate-twinkle"
          style={{
            left: s.left,
            top: s.top,
            width: s.size,
            height: s.size,
            boxShadow: `0 0 ${s.size * 2}px rgba(255, 255, 255, 0.8)`,
            "--duration": `${s.duration}s`,
            "--delay": `${s.delay}s`,
          } as React.CSSProperties}
        />
      ))}
    </div>
  );
}

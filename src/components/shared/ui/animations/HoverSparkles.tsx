"use client";

import { useState, useEffect } from "react";
import { cn } from "@/components/shared/lib/utils";

interface ResponsiveSparklesProps {
  count?: number;
  className?: string;
}

export function ResponsiveSparkles({ count = 20, className }: ResponsiveSparklesProps) {
  const [sparkles, setSparkles] = useState<Array<{ left: string; top: string; size: number; duration: number; delay: number }>>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    // Pre-generate the absolute maximum number of sparkles (40) once on mount.
    // We never re-generate them on hover/selection to prevent destroying the ongoing animations 
    // of the sparkles that are already visible. The `count` prop purely slices this array during render.
    setSparkles(Array.from({ length: 40 }).map(() => ({
      left: `${Math.random() * 100}%`,
      top: `${Math.random() * 100}%`,
      size: 1 + Math.random() * 2, // 1px to 3px
      duration: 3 + Math.random() * 4,
      delay: Math.random() * 5, 
    })));
  }, []);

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

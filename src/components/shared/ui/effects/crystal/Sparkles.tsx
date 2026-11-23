"use client";

import { forwardRef, useMemo } from "react";
import { useCrystal, type SublayerProps } from "./context";

interface SparklesProps extends SublayerProps {
  count?: number;
}

const CrystalSparkles = forwardRef<SVGGElement, SparklesProps>(
  ({ count = 6, ...props }, ref) => {
    const { id, bounds, animationScale } = useCrystal();

    const sparkles = useMemo(() => {
      const result: { cx: number; cy: number; r: number; dur: number; begin: number }[] = [];
      for (let i = 0; i < count; i++) {
        const t = i / count;
        result.push({
          cx: bounds.x + bounds.width * (0.2 + 0.6 * ((t * 7.3 + 0.2) % 1)),
          cy: bounds.y + bounds.height * (0.25 + 0.55 * ((t * 5.7 + 0.1) % 1)),
          r: 1 + (i % 3) * 0.5,
          dur: (3 + (i % 3) * 0.75) * animationScale,
          begin: i * 0.5 * animationScale,
        });
      }
      return result;
    }, [bounds, count, animationScale]);

    return (
      <g ref={ref} clipPath={`url(#${id}-clip)`} {...props}>
        <g clipPath={`url(#${id}-fill)`}>
          {sparkles.map((s, i) => (
            <circle
              key={i}
              cx={s.cx}
              cy={s.cy}
              r={s.r}
              fill="white"
              filter={`url(#${id}-sparkle)`}
            >
              <animate
                attributeName="opacity"
                values="0;1;0"
                dur={`${s.dur}s`}
                repeatCount="indefinite"
                begin={`${s.begin}s`}
              />
            </circle>
          ))}
        </g>
      </g>
    );
  }
);
CrystalSparkles.displayName = "Crystal.Sparkles";

export default CrystalSparkles;

"use client";

import { forwardRef } from "react";
import { useCrystal, type SublayerProps } from "./context";

const CrystalPulse = forwardRef<SVGGElement, SublayerProps>((props, ref) => {
  const { shape, id, isCritical, animationScale, scale } = useCrystal();

  if (!isCritical) return null;

  return (
    <g ref={ref} {...props}>
      {/* Full crystal energy pulse */}
      <polygon points={shape} fill="white" opacity="0">
        <animate
          attributeName="opacity"
          values="0;0.08;0"
          dur={`${2 * animationScale}s`}
          repeatCount="indefinite"
        />
      </polygon>
      {/* Intensified edge glow */}
      <polygon
        points={shape}
        fill="none"
        stroke="#22d3ee"
        strokeWidth={2 * scale}
        filter={`url(#${id}-aura)`}
        opacity="0.6"
      >
        <animate
          attributeName="opacity"
          values="0.4;0.7;0.4"
          dur={`${1.5 * animationScale}s`}
          repeatCount="indefinite"
        />
      </polygon>
    </g>
  );
});
CrystalPulse.displayName = "Crystal.Pulse";

export default CrystalPulse;

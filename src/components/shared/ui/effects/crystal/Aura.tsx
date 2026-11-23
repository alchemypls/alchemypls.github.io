"use client";

import { forwardRef } from "react";
import { useCrystal, type SublayerProps } from "./context";

const CrystalAura = forwardRef<SVGGElement, SublayerProps>((props, ref) => {
  const { shape, id, animationScale, scale } = useCrystal();

  return (
    <g ref={ref} {...props}>
      <polygon
        points={shape}
        fill="none"
        stroke={`url(#${id}-edge)`}
        strokeWidth={3 * scale}
        filter={`url(#${id}-aura)`}
        opacity="0.4"
      >
        <animate
          attributeName="opacity"
          values="0.3;0.5;0.3"
          dur={`${4 * animationScale}s`}
          repeatCount="indefinite"
        />
      </polygon>
    </g>
  );
});
CrystalAura.displayName = "Crystal.Aura";

export default CrystalAura;

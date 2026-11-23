"use client";

import { forwardRef } from "react";
import { useCrystal, type SublayerProps } from "./context";

const CrystalWireframe = forwardRef<SVGGElement, SublayerProps>((props, ref) => {
  const { shape, id, animationScale, scale } = useCrystal();

  return (
    <g ref={ref} {...props}>
      {/* Primary neon edge */}
      <polygon
        points={shape}
        fill="none"
        stroke={`url(#${id}-edge)`}
        strokeWidth={1.5 * scale}
        strokeLinejoin="round"
        filter={`url(#${id}-glow)`}
      >
        <animate
          attributeName="stroke-width"
          values={`${1.5 * scale};${2 * scale};${1.5 * scale}`}
          dur={`${3 * animationScale}s`}
          repeatCount="indefinite"
        />
      </polygon>
      {/* Secondary white trace */}
      <polygon
        points={shape}
        fill="none"
        stroke="white"
        strokeWidth={0.5 * scale}
        strokeLinejoin="round"
        opacity="0.3"
      >
        <animate
          attributeName="opacity"
          values="0.2;0.4;0.2"
          dur={`${5 * animationScale}s`}
          repeatCount="indefinite"
        />
      </polygon>
    </g>
  );
});
CrystalWireframe.displayName = "Crystal.Wireframe";

export default CrystalWireframe;

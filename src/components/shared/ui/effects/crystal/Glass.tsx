"use client";

import { forwardRef } from "react";
import { useCrystal, topHalfPolygon, type SublayerProps } from "./context";

const CrystalGlass = forwardRef<SVGGElement, SublayerProps>((props, ref) => {
  const { id, bounds, centroid, vertices, animationScale } = useCrystal();
  const refractionPoly = topHalfPolygon(vertices, centroid);

  return (
    <g ref={ref} clipPath={`url(#${id}-clip)`} {...props}>
      {/* Dark glass base */}
      <rect x={bounds.x} y={bounds.y} width={bounds.width} height={bounds.height} fill="#0a0e1a" opacity="0.35" />
      {/* Refraction highlight on upper half */}
      <polygon points={refractionPoly} fill="white" opacity="0.04" />
      {/* Breathing glass edge catch */}
      <rect x={bounds.x} y={bounds.y} width={bounds.width} height={bounds.height} fill="white">
        <animate
          attributeName="opacity"
          values="0.01;0.03;0.01"
          dur={`${5 * animationScale}s`}
          repeatCount="indefinite"
        />
      </rect>
    </g>
  );
});
CrystalGlass.displayName = "Crystal.Glass";

export default CrystalGlass;

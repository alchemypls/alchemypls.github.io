"use client";

import { forwardRef } from "react";
import { useCrystal, type SublayerProps } from "./context";

interface NebulaProps extends SublayerProps {
  showFillLine?: boolean;
}

const CrystalNebula = forwardRef<SVGGElement, NebulaProps>(
  ({ showFillLine = true, ...props }, ref) => {
    const { id, bounds, fillLevel, fillY, animationScale } = useCrystal();

    return (
      <g ref={ref} clipPath={`url(#${id}-clip)`} {...props}>
        <g clipPath={`url(#${id}-fill)`}>
          {/* Nebula gradient */}
          <rect x={bounds.x} y={bounds.y} width={bounds.width} height={bounds.height} fill={`url(#${id}-nebula)`}>
            <animate
              attributeName="opacity"
              values="0.7;0.9;0.7"
              dur={`${5 * animationScale}s`}
              repeatCount="indefinite"
            />
          </rect>

          {/* Cloud overlay */}
          <rect x={bounds.x} y={bounds.y} width={bounds.width} height={bounds.height} fill={`url(#${id}-cloud)`}>
            <animate
              attributeName="opacity"
              values="0.5;0.8;0.4;0.7;0.5"
              dur={`${10 * animationScale}s`}
              repeatCount="indefinite"
            />
          </rect>

          {/* Breathing brightness pulse */}
          <rect x={bounds.x} y={bounds.y} width={bounds.width} height={bounds.height} fill="white">
            <animate
              attributeName="opacity"
              values="0.02;0.06;0.02"
              dur={`${4 * animationScale}s`}
              repeatCount="indefinite"
            />
          </rect>

          {/* Cyan energy tint */}
          <rect x={bounds.x} y={bounds.y} width={bounds.width} height={bounds.height} fill="#22d3ee" opacity="0.1">
            <animate
              attributeName="opacity"
              values="0.08;0.15;0.08"
              dur={`${3 * animationScale}s`}
              repeatCount="indefinite"
            />
          </rect>
        </g>

        {/* Fill level line */}
        {showFillLine && fillLevel > 0 && fillLevel < 100 && (
          <line
            x1={bounds.x} y1={fillY}
            x2={bounds.x + bounds.width} y2={fillY}
            stroke="#22d3ee"
            strokeWidth="0.8"
            opacity="0.4"
          >
            <animate
              attributeName="opacity"
              values="0.3;0.6;0.3"
              dur={`${2 * animationScale}s`}
              repeatCount="indefinite"
            />
          </line>
        )}
      </g>
    );
  }
);
CrystalNebula.displayName = "Crystal.Nebula";

export default CrystalNebula;

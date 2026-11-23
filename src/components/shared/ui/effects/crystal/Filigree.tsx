"use client";

import { forwardRef, useMemo } from "react";
import { useCrystal, insetShape, type SublayerProps } from "./context";

const CrystalFiligree = forwardRef<SVGGElement, SublayerProps>((props, ref) => {
  const { id, vertices, centroid, scale } = useCrystal();

  // ── Facets: structural white inset lines ──
  const inner = insetShape(vertices, centroid, 0.2);
  const core = insetShape(vertices, centroid, 0.4);

  // ── Frame: gold concentric inset polygons ──
  const frames = [
    { factor: 0.1, strokeWidth: 0.8 * scale, opacity: 0.7 },
    { factor: 0.2, strokeWidth: 0.6 * scale, opacity: 0.5 },
    { factor: 0.32, strokeWidth: 0.8 * scale, opacity: 0.7 },
    { factor: 0.45, strokeWidth: 0.5 * scale, opacity: 0.4 },
  ];

  // Chevron accents at each vertex
  const chevrons = vertices.map((v) => {
    const dx = centroid.x - v.x;
    const dy = centroid.y - v.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    const nx = dx / len;
    const ny = dy / len;
    const px = -ny;
    const py = nx;
    const inset = 12 * scale;
    const spread = 8 * scale;
    const tipDist = 2 * scale;
    return {
      line1: {
        x1: v.x + nx * inset + px * spread,
        y1: v.y + ny * inset + py * spread,
        x2: v.x + nx * tipDist,
        y2: v.y + ny * tipDist,
      },
      line2: {
        x1: v.x + nx * inset - px * spread,
        y1: v.y + ny * inset - py * spread,
        x2: v.x + nx * tipDist,
        y2: v.y + ny * tipDist,
      },
    };
  });

  // Connector lines between adjacent frame edges
  const connectors = useMemo(() => {
    const innerFactor = 0.32;
    const outerFactor = 0.45;
    const innerVerts = vertices.map((v) => ({
      x: v.x + (centroid.x - v.x) * innerFactor,
      y: v.y + (centroid.y - v.y) * innerFactor,
    }));
    const outerVerts = vertices.map((v) => ({
      x: v.x + (centroid.x - v.x) * outerFactor,
      y: v.y + (centroid.y - v.y) * outerFactor,
    }));
    return vertices.map((_, i) => {
      const next = (i + 1) % vertices.length;
      const midInner = {
        x: (innerVerts[i].x + innerVerts[next].x) / 2,
        y: (innerVerts[i].y + innerVerts[next].y) / 2,
      };
      const midOuter = {
        x: (outerVerts[i].x + outerVerts[next].x) / 2,
        y: (outerVerts[i].y + outerVerts[next].y) / 2,
      };
      return { x1: midOuter.x, y1: midOuter.y, x2: midInner.x, y2: midInner.y };
    });
  }, [vertices, centroid]);

  const starPath = (cx: number, cy: number, size: number) => {
    const s = size;
    return `M${cx},${cy - s} L${cx + s * 0.3},${cy - s * 0.3} L${cx + s},${cy} L${cx + s * 0.3},${cy + s * 0.3} L${cx},${cy + s} L${cx - s * 0.3},${cy + s * 0.3} L${cx - s},${cy} L${cx - s * 0.3},${cy - s * 0.3} Z`;
  };

  const edgeMidpoints = vertices.map((v, i) => {
    const next = vertices[(i + 1) % vertices.length];
    return { x: (v.x + next.x) / 2, y: (v.y + next.y) / 2 };
  });

  return (
    <g ref={ref} {...props}>
      {/* Facets: structural white lines */}
      <g clipPath={`url(#${id}-clip)`}>
        {vertices.map((v, i) => (
          <line
            key={`spine-${i}`}
            x1={v.x} y1={v.y}
            x2={vertices[(i + Math.floor(vertices.length / 2)) % vertices.length].x}
            y2={vertices[(i + Math.floor(vertices.length / 2)) % vertices.length].y}
            stroke="white"
            strokeWidth="0.5"
            opacity="0.15"
          />
        ))}
        <polygon points={inner} fill="none" stroke="white" strokeWidth="0.5" opacity="0.12" />
        <polygon points={core} fill="none" stroke="white" strokeWidth="0.5" opacity="0.08" />
        {vertices.map((v, i) => {
          const next = vertices[(i + 1) % vertices.length];
          return (
            <line
              key={`diag-${i}`}
              x1={v.x} y1={v.y}
              x2={next.x} y2={next.y}
              stroke="white"
              strokeWidth="0.3"
              opacity="0.08"
            />
          );
        })}
      </g>

      {/* Frame: gold geometric lines */}
      <g stroke={`url(#${id}-gold)`} fill="none" filter={`url(#${id}-gold-glow)`}>
        {frames.map((f, i) => (
          <polygon
            key={`frame-${i}`}
            points={insetShape(vertices, centroid, f.factor)}
            strokeWidth={f.strokeWidth}
            opacity={f.opacity}
          />
        ))}
        {chevrons.map((ch, i) => (
          <g key={`chev-${i}`}>
            <line {...ch.line1} strokeWidth={0.6 * scale} opacity="0.6" />
            <line {...ch.line2} strokeWidth={0.6 * scale} opacity="0.6" />
          </g>
        ))}
        {connectors.map((c, i) => (
          <line key={`conn-${i}`} {...c} strokeWidth={0.5 * scale} opacity="0.4" />
        ))}
      </g>

      {/* Gold star sparkles */}
      <g fill="#C9A84C" filter={`url(#${id}-gold-glow)`}>
        <path d={starPath(centroid.x, centroid.y, 8 * scale)} opacity="0.8">
          <animate attributeName="opacity" values="0.5;0.9;0.5" dur="4s" repeatCount="indefinite" />
        </path>
        {edgeMidpoints.map((mp, i) => {
          const ix = mp.x + (centroid.x - mp.x) * 0.3;
          const iy = mp.y + (centroid.y - mp.y) * 0.3;
          return (
            <path key={`star-${i}`} d={starPath(ix, iy, 3 * scale)} opacity="0.6">
              <animate
                attributeName="opacity"
                values="0.3;0.7;0.3"
                dur={`${5 + i}s`}
                repeatCount="indefinite"
                begin={`${i * 1.2}s`}
              />
            </path>
          );
        })}
      </g>
    </g>
  );
});
CrystalFiligree.displayName = "Crystal.Filigree";

export default CrystalFiligree;

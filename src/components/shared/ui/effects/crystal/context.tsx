"use client";

import {
  createContext,
  useContext,
  useId,
  useMemo,
  type ReactNode,
  type SVGAttributes,
} from "react";

// ────────────────────────────────────────────────────────────
// Geometry Utilities
// ────────────────────────────────────────────────────────────

export interface Point {
  x: number;
  y: number;
}

export function parsePoints(str: string): Point[] {
  return str
    .trim()
    .split(/\s+/)
    .map((pair) => {
      const [x, y] = pair.split(",").map(Number);
      return { x, y };
    });
}

export function computeCentroid(vertices: Point[]): Point {
  const n = vertices.length;
  const sum = vertices.reduce(
    (acc, v) => ({ x: acc.x + v.x, y: acc.y + v.y }),
    { x: 0, y: 0 }
  );
  return { x: sum.x / n, y: sum.y / n };
}

/** Interpolate each vertex toward centroid by `factor` (0 = original, 1 = centroid). */
export function insetShape(vertices: Point[], centroid: Point, factor: number): string {
  return vertices
    .map((v) => {
      const x = v.x + (centroid.x - v.x) * factor;
      const y = v.y + (centroid.y - v.y) * factor;
      return `${x},${y}`;
    })
    .join(" ");
}

/** Build a refraction polygon from the top half of the shape. */
export function topHalfPolygon(vertices: Point[], centroid: Point): string {
  return vertices
    .map((v) => `${v.x},${v.y < centroid.y ? v.y : centroid.y}`)
    .join(" ");
}

// ────────────────────────────────────────────────────────────
// Context
// ────────────────────────────────────────────────────────────

export interface CrystalContextValue {
  id: string;
  shape: string;
  vertices: Point[];
  centroid: Point;
  bounds: { x: number; y: number; width: number; height: number };
  fillLevel: number;
  fillY: number;
  fillHeight: number;
  isCritical: boolean;
  nebulaColors: string[];
  cloudColors: string[];
  edgeColors: string[];
  animationScale: number;
  scale: number;
}

export const CrystalContext = createContext<CrystalContextValue | null>(null);

export function useCrystal(): CrystalContextValue {
  const ctx = useContext(CrystalContext);
  if (!ctx) throw new Error("Crystal sublayer must be used inside <Crystal>");
  return ctx;
}

export type SublayerProps = SVGAttributes<SVGGElement>;

// ────────────────────────────────────────────────────────────
// Root Component
// ────────────────────────────────────────────────────────────

export interface CrystalRootProps {
  shape: string;
  viewBox?: [number, number];
  fillLevel?: number;
  isCritical?: boolean;
  nebulaColors?: string[];
  cloudColors?: string[];
  edgeColors?: string[];
  animationScale?: number;
  preserveAspectRatio?: string;
  className?: string;
  children: ReactNode;
}

const DEFAULT_NEBULA = ["#67e8f9", "#c4b5fd", "#f9a8d4", "#6ee7b7"];
const DEFAULT_CLOUD = ["#f0abfc", "#a5f3fc", "#fde68a", "#c4b5fd"];
const DEFAULT_EDGE = ["#22d3ee", "#e879f9", "#34d399", "#a78bfa"];

export default function CrystalRoot({
  shape,
  viewBox: pageViewBoxProp,
  fillLevel = 0,
  isCritical = false,
  nebulaColors = DEFAULT_NEBULA,
  cloudColors = DEFAULT_CLOUD,
  edgeColors = DEFAULT_EDGE,
  animationScale = 1,
  preserveAspectRatio,
  className,
  children,
}: CrystalRootProps) {
  const reactId = useId();
  const id = `crystal${reactId.replace(/:/g, "")}`;

  const vertices = useMemo(() => parsePoints(shape), [shape]);
  const centroid = useMemo(() => computeCentroid(vertices), [vertices]);

  const bounds = useMemo(() => {
    if (pageViewBoxProp) {
      const [w, h] = pageViewBoxProp;
      return { x: 0, y: 0, width: w, height: h };
    }
    if (vertices.length === 0) return { x: 0, y: 0, width: 100, height: 100 };

    const xs = vertices.map((v) => v.x);
    const ys = vertices.map((v) => v.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    const padding = 2;
    return {
      x: minX - padding,
      y: minY - padding,
      width: maxX - minX + padding * 2,
      height: maxY - minY + padding * 2,
    };
  }, [pageViewBoxProp, vertices]);

  const scale = useMemo(() => Math.min(bounds.width, bounds.height) / 200, [bounds]);

  const fillHeight = (fillLevel / 100) * bounds.height;
  const fillY = bounds.y + bounds.height - fillHeight;

  const ctx = useMemo<CrystalContextValue>(
    () => ({
      id,
      shape,
      vertices,
      centroid,
      bounds,
      fillLevel,
      fillY,
      fillHeight,
      isCritical,
      nebulaColors,
      cloudColors,
      edgeColors,
      animationScale,
      scale,
    }),
    [id, shape, vertices, centroid, bounds, fillLevel, fillY, fillHeight, isCritical, nebulaColors, cloudColors, edgeColors, animationScale, scale]
  );

  const nebulaLoop = [...nebulaColors, nebulaColors[0]].join(";");
  const nebulaLoopShift1 = [...nebulaColors.slice(1), nebulaColors[0], nebulaColors[1]].join(";");
  const nebulaLoopShift2 = [...nebulaColors.slice(2), ...nebulaColors.slice(0, 2), nebulaColors[2]].join(";");
  const nebulaLoopShift3 = [...nebulaColors.slice(3), ...nebulaColors.slice(0, 3), nebulaColors[3]].join(";");

  const edgeLoop = [...edgeColors, edgeColors[0]].join(";");
  const edgeLoopShift1 = [...edgeColors.slice(1), edgeColors[0], edgeColors[1]].join(";");
  const edgeLoopShift2 = [...edgeColors.slice(2), ...edgeColors.slice(0, 2), edgeColors[2]].join(";");

  const cloudLoop = [...cloudColors, cloudColors[0]].join(";");

  return (
    <CrystalContext.Provider value={ctx}>
      <svg
        viewBox={`${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`}
        preserveAspectRatio={preserveAspectRatio}
        className={className}
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <clipPath id={`${id}-clip`}>
            <polygon points={shape} />
          </clipPath>

          <clipPath id={`${id}-fill`}>
            <rect x={bounds.x} y={fillY} width={bounds.width} height={fillHeight} />
          </clipPath>

          <linearGradient id={`${id}-nebula`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%">
              <animate attributeName="stop-color" values={nebulaLoop} dur={`${8 * animationScale}s`} repeatCount="indefinite" />
              <animate attributeName="stop-opacity" values="0.6;0.8;0.6;0.7;0.6" dur={`${8 * animationScale}s`} repeatCount="indefinite" />
            </stop>
            <stop offset="35%">
              <animate attributeName="stop-color" values={nebulaLoopShift1} dur={`${8 * animationScale}s`} repeatCount="indefinite" />
              <animate attributeName="stop-opacity" values="0.5;0.7;0.8;0.6;0.5" dur={`${8 * animationScale}s`} repeatCount="indefinite" />
            </stop>
            <stop offset="65%">
              <animate attributeName="stop-color" values={nebulaLoopShift2} dur={`${8 * animationScale}s`} repeatCount="indefinite" />
              <animate attributeName="stop-opacity" values="0.7;0.5;0.6;0.8;0.7" dur={`${8 * animationScale}s`} repeatCount="indefinite" />
            </stop>
            <stop offset="100%">
              <animate attributeName="stop-color" values={nebulaLoopShift3} dur={`${8 * animationScale}s`} repeatCount="indefinite" />
              <animate attributeName="stop-opacity" values="0.8;0.6;0.5;0.7;0.8" dur={`${8 * animationScale}s`} repeatCount="indefinite" />
            </stop>
          </linearGradient>

          <radialGradient id={`${id}-cloud`} cx="50%" cy="50%" r="60%">
            <stop offset="0%">
              <animate attributeName="stop-color" values={cloudLoop} dur={`${12 * animationScale}s`} repeatCount="indefinite" />
              <animate attributeName="stop-opacity" values="0.4;0.6;0.3;0.5;0.4" dur={`${12 * animationScale}s`} repeatCount="indefinite" />
            </stop>
            <stop offset="100%" stopColor="transparent" stopOpacity="0" />
          </radialGradient>

          <linearGradient id={`${id}-edge`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%">
              <animate attributeName="stop-color" values={edgeLoop} dur={`${6 * animationScale}s`} repeatCount="indefinite" />
            </stop>
            <stop offset="50%">
              <animate attributeName="stop-color" values={edgeLoopShift1} dur={`${6 * animationScale}s`} repeatCount="indefinite" />
            </stop>
            <stop offset="100%">
              <animate attributeName="stop-color" values={edgeLoopShift2} dur={`${6 * animationScale}s`} repeatCount="indefinite" />
            </stop>
          </linearGradient>

          <linearGradient id={`${id}-gold`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F0D890" />
            <stop offset="50%" stopColor="#C9A84C" />
            <stop offset="100%" stopColor="#8B7530" />
          </linearGradient>

          <filter id={`${id}-glow`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <filter id={`${id}-aura`} x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="8" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="blur" />
            </feMerge>
          </filter>

          <filter id={`${id}-sparkle`} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <filter id={`${id}-gold-glow`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {children}
      </svg>
    </CrystalContext.Provider>
  );
}
CrystalRoot.displayName = "Crystal";

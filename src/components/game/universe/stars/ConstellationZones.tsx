import { Line } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Line2, LineSegments2 } from "three-stdlib";
import { useSurveyStore } from "@/store/surveyStore";
import { GAME_UNITS_PER_DEGREE } from "../../sim/sky";

export interface ZoneData {
  id: string;
  centroid: number[];
  polygon: number[][];
}

const SCALE = GAME_UNITS_PER_DEGREE; // world units per degree
const LINE_OPACITY = 0.15;
const FADE_SECONDS = 0.6;
/** Constellation names: Rajdhani 700 (the display face, as the page loaded it), in signal, 2 units tall. */
const LABEL_EM = 2;
const LABEL_PX = 64; // the label's bitmap: px per em
const SIGNAL = "#3dbdb4";

/**
 * A constellation's name, drawn once to a canvas in the page's own font and
 * shown on a plane (it was drei's Text: troika, ~85 KB gzipped of script and
 * a font file of its own, for 13 still words).
 */
function ZoneLabel({ text, x, y }: { text: string; x: number; y: number }) {
  const [tex, setTex] = useState<{ t: THREE.CanvasTexture; w: number; h: number } | null>(null);
  useEffect(() => {
    let dead = false;
    let made: THREE.CanvasTexture | null = null;
    const family = getComputedStyle(document.documentElement).getPropertyValue("--font-rajdhani").trim() || "sans-serif";
    const font = `700 ${LABEL_PX}px ${family}`;
    document.fonts.load(font).catch(() => {}).then(() => {
      if (dead) return;
      const c = document.createElement("canvas");
      const g = c.getContext("2d")!;
      g.font = font;
      const pad = Math.ceil(LABEL_PX * 0.1);
      c.width = Math.ceil(g.measureText(text).width) + pad * 2;
      c.height = Math.ceil(LABEL_PX * 1.25);
      g.font = font;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = SIGNAL;
      g.fillText(text, c.width / 2, c.height / 2);
      made = new THREE.CanvasTexture(c);
      made.colorSpace = THREE.SRGBColorSpace;
      made.anisotropy = 4;
      setTex({ t: made, w: (c.width / LABEL_PX) * LABEL_EM, h: (c.height / LABEL_PX) * LABEL_EM });
    });
    return () => {
      dead = true;
      made?.dispose();
    };
  }, [text]);
  if (!tex) return null;
  return (
    <mesh position={[x, y, -0.7]}>
      <planeGeometry args={[tex.w, tex.h]} />
      <meshBasicMaterial map={tex.t} transparent opacity={0.8} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/** One zone's boundary, fading in while `on` and out after. */
function ZoneBoundary({ points, on }: { points: THREE.Vector3[]; on: boolean }) {
  const ref = useRef<Line2 | LineSegments2>(null);
  const level = useRef(0);
  useFrame((_, delta) => {
    const line = ref.current;
    if (!line) return;
    const target = on ? 1 : 0;
    const step = Math.min(0.1, delta) / FADE_SECONDS;
    level.current = target > level.current
      ? Math.min(target, level.current + step)
      : Math.max(target, level.current - step);
    const k = level.current * level.current * (3 - 2 * level.current);
    line.material.opacity = LINE_OPACITY * k;
    line.visible = level.current > 0;
  });
  // (no `visible` prop: drei passes props to the material too, which would hide it for good)
  return <Line ref={ref} points={points} color="#fff4e3" lineWidth={1} transparent opacity={0} />;
}

export default function ConstellationZones({ zones }: { zones: ZoneData[] }) {
  const unlockedConstellations = useSurveyStore((state) => state.unlockedConstellations);
  const showZoneLines = useSurveyStore((state) => state.showZoneLines);
  const active = useSurveyStore((state) => state.activeConstellation);

  const zoneLines = useMemo(() =>
    zones.map((zone) =>
      zone.polygon.map((pt) => new THREE.Vector3(pt[0] * SCALE, pt[1] * SCALE, -0.7))
    ),
  [zones]);

  return (
    <group>
      {zones.map((zone, i) => {
        const isUnlocked = unlockedConstellations.includes(zone.id);
        return (
          <group key={zone.id}>
            {/* Boundary: only the constellation the butterfly is latched in, fading in and out */}
            <ZoneBoundary points={zoneLines[i]} on={showZoneLines && zone.id === active} />

            {isUnlocked && <ZoneLabel text={zone.id.toUpperCase()} x={zone.centroid[0] * SCALE} y={zone.centroid[1] * SCALE} />}
          </group>
        );
      })}
    </group>
  );
}

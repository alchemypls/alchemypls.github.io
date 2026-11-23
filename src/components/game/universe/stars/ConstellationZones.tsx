import { Line, Text } from "@react-three/drei";
import { Suspense, useMemo, useRef } from "react";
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
/** Constellation names: Rajdhani (the display face) from a font file (troika can't use CSS fonts), in signal. */
const LABEL_FONT = "/fonts/rajdhani-700.woff";
const SIGNAL = "#3dbdb4";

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

            {/* Own boundary: the label's font loads on first use, and that mustn't blank the sky */}
            {isUnlocked && (
              <Suspense fallback={null}>
                <Text
                  position={[zone.centroid[0] * SCALE, zone.centroid[1] * SCALE, -0.7]}
                  font={LABEL_FONT}
                  fontSize={2}
                  color={SIGNAL}
                  fillOpacity={0.8}
                  anchorX="center"
                  anchorY="middle"
                >
                  {zone.id.toUpperCase()}
                </Text>
              </Suspense>
            )}
          </group>
        );
      })}
    </group>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import MilkyWay from "../universe/space/MilkyWay";
import Cirrus from "../universe/space/Cirrus";
import NebulaField, { NEBULAE, bakeExtent } from "../universe/space/NebulaField";
import SkyStars, { fetchSkyStars, SkyStarData } from "../universe/space/SkyStars";
import DSOLayer, { DSOData } from "../universe/space/DSOLayer";
import { FIELD_BG_MARGIN_DEG, GAME_UNITS_PER_DEGREE, growField, projectSky, skyField } from "../sim/sky";
import { GameStar } from "../types";

/**
 * Dev-only: the background sky alone, looked at square-on. Jump to a nebula,
 * or set ?ra=<deg>&dec=<deg>&fov=<deg tall>. fov ≈ 7.5 is the play zoom.
 */

const SCALE = GAME_UNITS_PER_DEGREE;

function Aim({ ra, dec, fov }: { ra: number; dec: number; fov: number }) {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    const p = projectSky(ra / 15, dec, SCALE);
    const z = (fov * SCALE) / 2 / Math.tan((30 * Math.PI) / 180);
    camera.position.set(p.x, p.y, z);
    camera.lookAt(p.x, p.y, 0);
  }, [camera, ra, dec, fov]);
  return null;
}

export default function NebulaSandbox() {
  const [data, setData] = useState<{ nodes: GameStar[]; sky: SkyStarData; dsos: DSOData[] } | null>(null);
  const [view, setView] = useState({ ra: NEBULAE[0].ra, dec: NEBULAE[0].dec, fov: 7.5 });
  /** ?hide=haze,cirrus,nebulae,stars,dso — leave layers out, to see what's what. */
  const [hide, setHide] = useState<string[]>([]);
  // Load the data, then apply the URL overrides with it (after mount: reading
  // the URL during render would differ from the server's HTML; nothing draws
  // before the data arrives, so the view is right on the first frame)
  useEffect(() => {
    const json = (u: string) => fetch(u).then((r) => r.json());
    Promise.all([json("/data/autumn_nodes.json"), fetchSkyStars(), json("/data/autumn_dsos.json")])
      .then(([nodes, sky, dsos]) => {
        const q = new URLSearchParams(window.location.search);
        const n = (k: string, d: number) => (q.get(k) != null ? Number(q.get(k)) : d);
        setView((v) => ({ ra: n("ra", v.ra), dec: n("dec", v.dec), fov: n("fov", v.fov) }));
        setHide((q.get("hide") ?? "").split(",").filter(Boolean));
        setData({ nodes, sky, dsos });
      });
  }, []);
  const bg = useMemo(() => (data ? growField(skyField(data.nodes), FIELD_BG_MARGIN_DEG) : null), [data]);

  return (
    <div className="fixed inset-0 bg-black">
      <Canvas camera={{ position: [0, 0, 50], fov: 60, far: 2000 }} gl={{ antialias: true, alpha: false }} dpr={[1, 2]}>
        <color attach="background" args={["#000000"]} />
        <Aim {...view} />
        {data && bg && (
          <>
            {!hide.includes("haze") && <MilkyWay field={bg} />}
            {!hide.includes("cirrus") && <Cirrus field={bg} />}
            {!hide.includes("nebulae") && <NebulaField />}
            {!hide.includes("stars") && <SkyStars data={data.sky} field={bg} />}
            {!hide.includes("dso") && <DSOLayer dsos={data.dsos} />}
          </>
        )}
      </Canvas>
      <div className="absolute top-2 left-2 flex flex-wrap gap-1 max-w-[70%] text-xs font-mono">
        {NEBULAE.map((n) => (
          <button key={n.name} className="px-2 py-1 bg-white/10 text-white/80 hover:bg-white/20"
            onClick={() => setView((v) => ({ ...v, ra: n.ra, dec: n.dec, fov: Math.max(2.5, bakeExtent(n).ey * 1.6) }))}>
            {n.name}
          </button>
        ))}
        {[["M31", 10.68, 41.27, 5], ["M33", 23.46, 30.66, 3]].map(([name, ra, dec, fov]) => (
          <button key={name as string} className="px-2 py-1 bg-white/10 text-white/80 hover:bg-white/20"
            onClick={() => setView({ ra: ra as number, dec: dec as number, fov: fov as number })}>{name}</button>
        ))}
      </div>
      <div className="absolute bottom-2 left-2 text-xs font-mono text-white/60">
        ra {view.ra.toFixed(2)} dec {view.dec.toFixed(2)} fov {view.fov}°
        {" "}<button className="px-2 bg-white/10" onClick={() => setView((v) => ({ ...v, fov: v.fov * 1.5 }))}>−</button>
        {" "}<button className="px-2 bg-white/10" onClick={() => setView((v) => ({ ...v, fov: v.fov / 1.5 }))}>+</button>
      </div>
    </div>
  );
}

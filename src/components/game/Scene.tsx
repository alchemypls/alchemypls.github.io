"use client";

import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect, useRef, useState } from "react";
import { Preload } from "@react-three/drei";
import Universe from "./universe/stars/north_hem/autumn_stars";
import { PlayLayers } from "./play/SkyPlay";
import { SKY_MAX_DPR } from "./render/pixelRatio";

/**
 * The 3D sky with the game drawn over it: canvases stacked on the R3F canvas —
 * settled firework art (warped by the moth), then the game in three layers:
 * under the stars (strings, silk, fireworks), the stars' flames (WebGL), and
 * over them (butterfly, moth, HUD bits).
 * Clicks land on the R3F canvas and are picked up from the wrapper.
 *
 * Covered in black until the sky has loaded and drawn its first frames, then
 * faded in, so loading (data, shader compiles) never shows.
 */
export default function Scene({ children }: { children?: React.ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const artRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const flamesRef = useRef<HTMLCanvasElement>(null);
  const topRef = useRef<HTMLCanvasElement>(null);
  const [layers, setLayers] = useState<PlayLayers>({ root: null, art: null, overlay: null, flames: null, top: null });
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setLayers({
      root: rootRef.current, art: artRef.current, overlay: overlayRef.current,
      flames: flamesRef.current, top: topRef.current,
    });
  }, []);

  return (
    <div ref={rootRef} className="relative w-full h-full">
      <Canvas
        camera={{ position: [0, 0, 50], fov: 60 }}
        className="w-full h-full"
        gl={{ antialias: true, alpha: false }}
        dpr={[1, SKY_MAX_DPR]}
      >
        <Suspense fallback={null}>
          <color attach="background" args={['#000000']} />
          <Universe layers={layers} onReady={() => setReady(true)} />
          {children}
          <Preload all />
        </Suspense>
      </Canvas>
      <canvas ref={artRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      <canvas ref={overlayRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      <canvas ref={flamesRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      <canvas ref={topRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      <div
        className={`absolute inset-0 bg-void pointer-events-none transition-opacity duration-(--duration-scene) ease-(--ease-enter) ${ready ? "opacity-0" : "opacity-100"}`}
      />
    </div>
  );
}

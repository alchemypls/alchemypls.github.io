"use client";

import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect, useRef, useState } from "react";
import { Preload } from "@react-three/drei";
import Universe from "./universe/stars/north_hem/autumn_stars";
import { PlayLayers } from "./play/SkyPlay";
import { SKY_MAX_DPR } from "./render/pixelRatio";
import { useOpening } from "@/components/home/opening/openingStore";
import { coverOff } from "@/components/home/opening/Opening";

/**
 * The 3D sky with the game drawn over it: canvases stacked on the R3F canvas —
 * settled firework art (warped by the moth), then the game in three layers:
 * under the stars (strings, silk, fireworks), the stars' flames (WebGL), and
 * over them (butterfly, moth, HUD bits).
 * Clicks land on the R3F canvas and are picked up from the wrapper.
 *
 * Covered in black (#space-cover) until the Opening turns space on, after the
 * sky has loaded and drawn its first frames, so loading never shows (a skip
 * before then turns the site on and leaves the sky covered until it's drawn).
 */
export default function Scene({ children }: { children?: React.ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const artRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const flamesRef = useRef<HTMLCanvasElement>(null);
  const topRef = useRef<HTMLCanvasElement>(null);
  const coverRef = useRef<HTMLDivElement>(null);
  // The cover comes off once space is on and the sky has drawn, either order
  const docked = useOpening((s) => s.phase === "docked");
  const skyReady = useOpening((s) => s.skyReady);
  useEffect(() => {
    if (docked && skyReady && coverRef.current) coverOff(coverRef.current);
  }, [docked, skyReady]);
  const [layers, setLayers] = useState<PlayLayers>({ root: null, art: null, overlay: null, flames: null, top: null });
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
        // No multisampling: nothing in the sky has a hard edge to smooth (soft
        // haze, round stars, lines and text that smooth their own), and 4x MSAA
        // made every full-screen layer blend four samples a pixel (Intel UHD,
        // 1080p: ~39 -> ~48 fps on the site, Dec 3)
        gl={{ antialias: false, alpha: false }}
        dpr={[1, SKY_MAX_DPR]}
      >
        <Suspense fallback={null}>
          <color attach="background" args={['#000000']} />
          <Universe layers={layers} onReady={useOpening.getState().setSkyReady} />
          {children}
          <Preload all />
        </Suspense>
      </Canvas>
      <canvas ref={artRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      <canvas ref={overlayRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      <canvas ref={flamesRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      {/* Space is dark until the Opening turns it on; the moth's layer sits over
          it (he comes out of his cocoon in the transmitter) */}
      <div ref={coverRef} id="space-cover" className="absolute inset-0 bg-void pointer-events-none" />
      <canvas ref={topRef} className="absolute inset-0 w-full h-full pointer-events-none" />
    </div>
  );
}

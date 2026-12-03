"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useContextRestores } from "../../render/contextRestore";
import { sightLevelsKey } from "./sightLevels";

/**
 * PROTOTYPE (opt in with `?sky=cache`): the still sky layers drawn once into
 * one texture and reused, instead of stacked every frame.
 *
 * The Milky Way, the Cirrus sheets, the nebulae and the deep-sky objects don't
 * change as you fly; only the camera moves over them. So they are drawn
 * together into a texture covering the view plus a margin, seen from the
 * camera itself, and each frame shows that one texture on a plane where they
 * lie. The camera then pans and zooms over the plane for free; the layers are
 * drawn again only when the view nears the edge of what was drawn, zooms past
 * a slack, the canvas resizes, a sight brightens (sightLevels), or the
 * context comes back after a loss.
 *
 * The bake happens in the plane's onBeforeRender, with the camera exactly as
 * it is drawn this frame (the way three's Reflector renders its mirror).
 *
 * Trade-offs: the layers sit at z −2.2…−1.6 and the plane at one depth, so
 * between bakes they lose their (sub-pixel to few-pixel) parallax; a bake
 * costs about (1 + 2·MARGIN)² times the old stack, once.
 */

/** Extra drawn on each side, as a fraction of the view. */
const MARGIN = 0.2;
/** Re-draw when the camera's distance changes by more than this (texels stop matching pixels). */
const ZOOM_SLACK = 0.1;
/** The plane's depth: the deep-sky objects' (the crispest layer, so it keeps its place exactly). */
const PLANE_Z = -1.6;

export const SKY_CACHE =
  typeof window !== "undefined" && new URLSearchParams(window.location.search).get("sky") === "cache";

const SHOW_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
/** The bytes as baked: the layers' shaders wrote screen values already. */
const SHOW_FRAG = /* glsl */ `
uniform sampler2D uTex;
varying vec2 vUv;
void main() { gl_FragColor = vec4(texture2D(uTex, vUv).rgb, 1.0); }
`;

export default function SkyCache({ children }: { children: React.ReactNode }) {
  const restores = useContextRestores();
  const layers = useRef<THREE.Group>(null);
  const plane = useRef<THREE.Mesh>(null);

  const target = useMemo(() => new THREE.WebGLRenderTarget(1, 1, {
    depthBuffer: false, generateMipmaps: false,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
  }), []);
  useEffect(() => () => target.dispose(), [target]);
  const uniforms = useMemo(() => ({ uTex: { value: target.texture } }), [target]);

  // What the texture holds: the camera it was drawn from and what has to match
  const baked = useRef({ x: 0, y: 0, d: 0, halfW: 0, halfH: 0, fov: 0, aspect: 0, w: 0, h: 0, sig: NaN, restores: -1 });
  const restoresRef = useRef(restores);
  useEffect(() => { restoresRef.current = restores; }, [restores]);

  useEffect(() => {
    const mesh = plane.current, group = layers.current;
    if (!mesh || !group) return;
    group.visible = false; // drawn only into the texture
    const cacheCam = new THREE.PerspectiveCamera();
    const buf = new THREE.Vector2();
    const stats = { bakes: 0, frames: 0 };
    (window as unknown as { __skyCache?: typeof stats }).__skyCache = stats;

    mesh.onBeforeRender = (renderer, _scene, cam) => {
      const camera = cam as THREE.PerspectiveCamera;
      if (!camera.isPerspectiveCamera) return;
      stats.frames++;
      const b = baked.current;
      const d = camera.position.z - PLANE_Z;
      const tanHalf = Math.tan((camera.fov * Math.PI) / 360);
      const halfH = d * tanHalf, halfW = halfH * camera.aspect;
      renderer.getDrawingBufferSize(buf);
      const sig = sightLevelsKey();
      const stale =
        b.restores !== restoresRef.current || b.sig !== sig ||
        b.w !== buf.x || b.h !== buf.y || b.fov !== camera.fov || b.aspect !== camera.aspect ||
        Math.abs(d / b.d - 1) > ZOOM_SLACK ||
        Math.abs(camera.position.x - b.x) + halfW > b.halfW ||
        Math.abs(camera.position.y - b.y) + halfH > b.halfH;
      if (!stale) return;

      // Draw the layers from this camera, with the view widened by the margin
      const k = 1 + 2 * MARGIN;
      const max = renderer.capabilities.maxTextureSize;
      const tw = Math.min(max, Math.round(buf.x * k)), th = Math.min(max, Math.round(buf.y * k));
      if (target.width !== tw || target.height !== th) target.setSize(tw, th);
      cacheCam.fov = (Math.atan(tanHalf * k) * 360) / Math.PI;
      cacheCam.aspect = camera.aspect;
      cacheCam.near = camera.near;
      cacheCam.far = camera.far;
      cacheCam.position.copy(camera.position);
      cacheCam.quaternion.copy(camera.quaternion);
      cacheCam.updateProjectionMatrix();
      cacheCam.updateMatrixWorld();

      const prevTarget = renderer.getRenderTarget();
      const prevClear = renderer.getClearColor(new THREE.Color());
      const prevAlpha = renderer.getClearAlpha();
      group.visible = true;
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      renderer.render(group, cacheCam);
      renderer.setRenderTarget(prevTarget);
      renderer.setClearColor(prevClear, prevAlpha);
      group.visible = false;

      // The plane covers exactly what was drawn, at its depth
      Object.assign(b, {
        x: camera.position.x, y: camera.position.y, d, halfW: halfW * k, halfH: halfH * k,
        fov: camera.fov, aspect: camera.aspect, w: buf.x, h: buf.y, sig, restores: restoresRef.current,
      });
      mesh.position.set(b.x, b.y, PLANE_Z);
      mesh.scale.set(2 * b.halfW, 2 * b.halfH, 1);
      mesh.updateMatrixWorld();
      stats.bakes++;
    };
    return () => { mesh.onBeforeRender = () => {}; };
  }, [target]);

  return (
    <group>
      <group ref={layers}>{children}</group>
      <mesh ref={plane} renderOrder={-100} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <shaderMaterial vertexShader={SHOW_VERT} fragmentShader={SHOW_FRAG} uniforms={uniforms} depthWrite={false} depthTest={false} />
      </mesh>
    </group>
  );
}

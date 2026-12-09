"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { SkyField, GAME_UNITS_PER_DEGREE } from "../../sim/sky";

/**
 * The real background sky: every catalogue star to the data's magnitude limit
 * (public/data/sky_stars.json, from src/scripts/generate_sky_stars.mjs), at
 * its true position, brightness and colour, over the play field. The playable stars aren't in it —
 * the game draws those as suns.
 *
 * Point sources: each is a fixed number of screen pixels set by its magnitude
 * (not by zoom), a soft core with a faint halo, the brightest with a faint
 * cross of diffraction spikes. A slow, slight shimmer. Fainter stars sit a
 * touch deeper, so the field has slight parallax as the camera moves.
 */

const SCALE = GAME_UNITS_PER_DEGREE; // world units per degree
/**
 * The field is cut into tiles this many degrees square, each its own Points
 * with a bounding sphere, so three skips the ones off screen (Dec 2 audit:
 * 143k points, ~2.7 ms a frame, drawn whole wherever you were looking).
 */
const TILE_DEG = 8;
/** How far past a tile's stars its sphere reaches (degrees): a bright star's halo at a tile's edge. */
const TILE_PAD_DEG = 1;

/** Star colours by spectral class (O B A F G K M), roughly as the eye sees them. */
const CLASS_COLORS = ["#9db4ff", "#aabfff", "#cad7ff", "#f8f7ff", "#fff4ea", "#ffd2a1", "#ffbe7a"];

const VERT = /* glsl */ `
attribute float aMag;
attribute vec3 aColor;
attribute float aPhase;
uniform float uTime;
uniform float uPixelRatio;
varying vec3 vColor;
varying float vAlpha;
varying float vCore;
varying float vSpike;
void main() {
  // Brightness from magnitude: mag 4 and brighter full, fading to ~0.3 at mag 9
  // and a dim floor past that (a softer fall-off than true flux, so the faint
  // field still reads on a screen)
  float flux = pow(10.0, -0.4 * (aMag - 4.0));
  float alpha = clamp(pow(flux, 0.3), 0.2, 1.0);
  // Gentle shimmer, a touch more on the fainter stars
  float tw = sin(uTime * (0.7 + aPhase * 0.9) + aPhase * 40.0) * sin(uTime * (1.3 + aPhase) + aPhase * 17.0);
  alpha *= 1.0 + tw * mix(0.12, 0.3, smoothstep(3.0, 8.0, aMag));
  // Core size grows with brightness; bright stars get room for a halo / spikes
  float bright = clamp(pow(10.0, -0.4 * (aMag - 1.0)), 0.0, 1.0);
  float core = 1.7 + 3.2 * sqrt(bright);
  float sprite = core * (1.0 + 4.0 * smoothstep(5.5, 1.0, aMag));
  vColor = aColor;
  vAlpha = alpha;
  vCore = core / sprite;
  vSpike = smoothstep(2.5, 0.5, aMag);
  gl_PointSize = sprite * uPixelRatio;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying float vCore;
varying float vSpike;
void main() {
  vec2 uv = (gl_PointCoord - 0.5) * 2.0; // -1…1 across the sprite
  float d = length(uv);
  if (d > 1.0) discard;
  // Soft core (white-hot centre, coloured toward its edge) + faint halo
  float c = d / max(vCore, 0.01);
  float core = exp(-c * c * 2.2);
  float halo = exp(-d * 5.0) * 0.35 * (1.0 - vCore);
  float spikes = (exp(-abs(uv.x) * 60.0) + exp(-abs(uv.y) * 60.0)) * (1.0 - d) * 0.5 * vSpike;
  float i = core + halo + spikes;
  vec3 col = mix(vColor, vec3(1.0), core * 0.5);
  gl_FragColor = vec4(col * i * vAlpha, 1.0);
}
`;

/** The background catalogue, flat [x°, y°, mag, class, …]. */
export interface SkyStarData { stars: Float32Array }

/**
 * public/data/sky_stars.bin (src/scripts/generate_sky_stars.mjs): packed
 * little-endian columns for n stars, Int16 x·100, Int16 y·100, Uint8 mag·10,
 * Uint8 class.
 */
export async function fetchSkyStars(url = "/data/sky_stars.bin"): Promise<SkyStarData> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const v = new DataView(await res.arrayBuffer());
  const n = Math.floor(v.byteLength / 6);
  const stars = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    stars[i * 4] = v.getInt16(i * 2, true) / 100;
    stars[i * 4 + 1] = v.getInt16(n * 2 + i * 2, true) / 100;
    stars[i * 4 + 2] = v.getUint8(n * 4 + i) / 10;
    stars[i * 4 + 3] = v.getUint8(n * 5 + i);
  }
  return { stars };
}

/** `field`: where to draw (degrees) — stars outside it are left out. */
export default function SkyStars({ data, field }: { data: SkyStarData; field: SkyField }) {
  const gl = useThree((s) => s.gl);
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uPixelRatio: { value: 1 } }), []);

  const tiles = useMemo(() => {
    const s = data.stars;
    const keep: number[] = [];
    for (let i = 0; i < s.length; i += 4) {
      const x = s[i], y = s[i + 1];
      if (x >= field.x0 && x <= field.x1 && y >= field.y0 && y <= field.y1) keep.push(i);
    }
    const n = keep.length;
    const pos = new Float32Array(n * 3), mag = new Float32Array(n);
    const col = new Float32Array(n * 3), phase = new Float32Array(n);
    const palette = CLASS_COLORS.map((h) => new THREE.Color(h));
    for (let i = 0; i < n; i++) {
      const j = keep[i];
      const m = s[j + 2];
      pos[i * 3] = s[j] * SCALE;
      pos[i * 3 + 1] = s[j + 1] * SCALE;
      // Fainter → a touch deeper, for slight parallax. Only a touch: the play
      // camera sits ~11 units up, so real depth would pull stars off their
      // true places beside the suns (z 0).
      pos[i * 3 + 2] = -(0.3 + 1.2 * Math.min(1, Math.max(0, (m - 3) / 6)));
      mag[i] = m;
      const c = palette[s[j + 3]] ?? palette[4];
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      const h = Math.sin(i * 12.9898) * 43758.5453;
      phase[i] = h - Math.floor(h);
    }
    // Into tiles (each star keeps the look it had as one Points: same phase)
    const byTile = new Map<string, number[]>();
    for (let i = 0; i < n; i++) {
      const j = keep[i];
      const key = `${Math.floor(s[j] / TILE_DEG)},${Math.floor(s[j + 1] / TILE_DEG)}`;
      let list = byTile.get(key);
      if (!list) byTile.set(key, (list = []));
      list.push(i);
    }
    const pick = (src: Float32Array, k: number, idx: number[]) => {
      const out = new Float32Array(idx.length * k);
      idx.forEach((i, m) => { for (let c = 0; c < k; c++) out[m * k + c] = src[i * k + c]; });
      return out;
    };
    return [...byTile.values()].map((idx) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pick(pos, 3, idx), 3));
      g.setAttribute("aMag", new THREE.BufferAttribute(pick(mag, 1, idx), 1));
      g.setAttribute("aColor", new THREE.BufferAttribute(pick(col, 3, idx), 3));
      g.setAttribute("aPhase", new THREE.BufferAttribute(pick(phase, 1, idx), 1));
      g.computeBoundingSphere();
      g.boundingSphere!.radius += TILE_PAD_DEG * SCALE;
      return g;
    });
  }, [data, field]);

  useEffect(() => () => tiles.forEach((g) => g.dispose()), [tiles]);

  // One material for every tile
  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, uniforms,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  }), [uniforms]);
  useEffect(() => () => material.dispose(), [material]);
  // Its clock and pixel ratio move every frame (through a ref, not the memo)
  const live = useRef(material);
  useEffect(() => { live.current = material; }, [material]);

  useFrame((_, delta) => {
    const u = live.current.uniforms;
    u.uTime.value += Math.min(0.1, delta);
    u.uPixelRatio.value = gl.getPixelRatio();
  });

  return (
    <>
      {tiles.map((g, i) => (
        <points key={i} geometry={g} material={material} renderOrder={-60} />
      ))}
    </>
  );
}

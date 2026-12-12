"use client";

import { useEffect, useLayoutEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useContextRestores } from "../../render/contextRestore";
import { SkyField, GAME_UNITS_PER_DEGREE } from "../../sim/sky";
import { NOISE2, ROT2 } from "../../render/glsl";
import { bakeAsync } from "../../render/bake";

/**
 * Galactic cirrus — the "integrated flux nebula": thin dust clouds lit by the
 * whole galaxy's starlight, which a deep exposure shows over most of the sky,
 * even far from the Milky Way. Warm brown where it's thick, a cooler blue-grey
 * in its thin, scattering edges, with dark voids between.
 *
 * Denser toward the galactic plane, and round the real high-latitude molecular
 * clouds of the autumn sky (MBM 53–55 in Pegasus, the Cepheus flare).
 *
 * Two sheets at slightly different depths, so it drifts with a little
 * parallax as the camera moves. Each sheet's (heavy, noise-built) shader runs
 * once when the sky loads, into a texture over the field (like the Milky Way
 * haze); each frame draws that, plus a fine grain so it stays crisp at play
 * zoom. The grain is baked too: one small tiling texture whose mipmaps fade it
 * out where it would be sub-pixel. (Shading the clouds live every frame cost a
 * laptop GPU most of its frame budget; the live grain alone, ~10 ms of it.)
 */

const SCALE = GAME_UNITS_PER_DEGREE; // world units per degree
/** Baked sheet texture: at most this many texels on its long side (~15 per degree over the field — the clouds are soft). */
const BAKE_MAX = 2048;
/** The bake stores sqrt(rgb × BAKE_GAIN) — precision in the faint wisps. */
const BAKE_GAIN = 4.0;
/** Grain texture: GRAIN_PX texels square, tiling every GRAIN_CELLS cells of its coarsest octave. */
const GRAIN_PX = 1024, GRAIN_CELLS = 64;

/**
 * The grain: three octaves of value noise (each twice as fine and 0.6× as
 * strong), periodic so the texture tiles. Mean 0.5; its mipmaps average toward
 * that, which is how an octave fades out when it's finer than a pixel.
 */
let grainTex: THREE.DataTexture | null = null;
function grainTexture(): THREE.DataTexture {
  if (grainTex) return grainTex;
  const N = GRAIN_PX, data = new Uint8Array(N * N), acc = new Float32Array(N * N);
  const hash = (x: number, y: number, o: number) => {
    let h = (x * 374761393 + y * 668265263 + o * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  let a = 0.5, total = 0;
  for (let o = 0; o < 3; o++) {
    const cells = GRAIN_CELLS << o, per = N / cells;
    // Each lattice corner's value once (it was hashed six times a texel: ~0.2 s at load)
    const lat = new Float64Array(cells * cells);
    for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) lat[j * cells + i] = hash(i, j, o);
    for (let y = 0; y < N; y++) {
      const fy = y / per, iy = Math.floor(fy), ty = fy - iy, uy = ty * ty * (3 - 2 * ty);
      const r0 = (iy % cells) * cells, r1 = ((iy + 1) % cells) * cells;
      for (let x = 0; x < N; x++) {
        const fx = x / per, ix = Math.floor(fx), tx = fx - ix, ux = tx * tx * (3 - 2 * tx);
        const x0 = ix % cells, x1 = (ix + 1) % cells;
        const top = lat[r0 + x0] + (lat[r0 + x1] - lat[r0 + x0]) * ux;
        const bot = lat[r1 + x0] + (lat[r1 + x1] - lat[r1 + x0]) * ux;
        acc[y * N + x] += a * (top + (bot - top) * uy);
      }
    }
    total += a; a *= 0.6;
  }
  for (let i = 0; i < N * N; i++) data[i] = Math.round((acc[i] / total) * 255);
  const t = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return (grainTex = t);
}

const VERT = /* glsl */ `
varying vec2 vSky;
void main() {
  vSky = (modelMatrix * vec4(position, 1.0)).xy / ${SCALE.toFixed(1)};
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const BAKE_FRAG = /* glsl */ `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
// x², exact on every GPU: pow(x, 2.0) is undefined for x < 0 (NaN, drawn white, on some phones)
float sq(float x) { return x * x; }
varying vec2 vSky;
uniform float uFreq;
uniform vec2 uSeed;

const float D2R = 0.01745329;

${NOISE2}
${ROT2}
/** fbm whose octaves fade out as they shrink below ~2 pixels (fp = noise units per pixel). */
float fbm(vec2 p, float fp) {
  float v = 0.0, a = 0.5, tot = 0.0;
  for (int i = 0; i < 6; i++) {
    float keep = 1.0 - smoothstep(0.25, 0.5, fp);
    v += a * mix(0.5, noise(p), keep);
    tot += a;
    p = ROT * p * 2.03 + 17.1; fp *= 2.03; a *= 0.5;
  }
  return v / tot;
}

/** Galactic latitude and longitude (radians) of a sky point (degrees). */
vec2 galactic(float ra, float dec) {
  float a = ra * D2R, d = dec * D2R;
  float aG = 192.85948 * D2R, dG = 27.12825 * D2R, lN = 122.93192 * D2R;
  float ca = cos(a - aG);
  float b = asin(clamp(sin(d) * sin(dG) + cos(d) * cos(dG) * ca, -1.0, 1.0));
  float l = lN - atan(cos(d) * sin(a - aG), sin(d) * cos(dG) - cos(d) * sin(dG) * ca);
  return vec2(b, atan(sin(l), cos(l)));
}

void main() {
  float dec = vSky.y;
  if (abs(dec) > 89.0) discard;
  vec2 gb = galactic(-vSky.x, dec);
  float bd = gb.x / D2R, ld = gb.y / D2R;

  vec2 s = vSky * uFreq + uSeed;
  float fp = length(fwidth(s));

  // Billows, gently warped (stronger warps read as marble, not cloud)
  vec2 q = vec2(fbm(s, fp), fbm(s + vec2(5.2, 1.3), fp));
  float f = fbm(s + 1.4 * q, fp * 1.4);
  // A second look a little "toward the light": the side of a billow facing
  // the galaxy's glow is brighter, the far side shadowed — gives it volume
  float fl = fbm(s + 1.4 * q + vec2(0.06, 0.1), fp * 1.4);

  // Where there's cirrus at all: patchy at high latitude, fuller toward the plane
  float cover = smoothstep(0.36, 0.68, fbm(vSky * uFreq * 0.22 + uSeed * 0.3 + 40.0, fp * 0.22));
  float plane = exp(-sq(bd / 22.0));
  // MBM 53–55 (Pegasus, l ≈ 90°, b ≈ −35°) and the Cepheus flare (l ≈ 110°, b ≈ +15°)
  float mbm = exp(-(sq((ld - 90.0) / 9.0) + sq((bd + 35.0) / 7.0)));
  float flare = exp(-(sq((ld - 110.0) / 14.0) + sq((bd - 15.0) / 8.0)));
  float amount = clamp(0.4 * cover + 0.25 * plane * (0.3 + cover) + 0.8 * (mbm + flare) * (0.5 + cover), 0.0, 1.1);

  float dens = smoothstep(0.32, 0.80, f) * amount;
  float lit = clamp(0.75 + (f - fl) * 9.0, 0.45, 1.35);
  // Colour by region (large scale): cool blue-grey scattering cirrus vs warm
  // brown dust; the thickest cores warmer still, and warmer toward the plane
  float tint = smoothstep(0.38, 0.62, fbm(vSky * uFreq * 0.35 + uSeed * 0.7 + 70.0, fp * 0.35));
  vec3 col = mix(vec3(0.24, 0.44, 0.52), vec3(0.66, 0.44, 0.25), tint);
  col = mix(col, vec3(0.72, 0.50, 0.30), smoothstep(0.65, 0.95, f) * 0.5 + plane * 0.3);
  float thick = smoothstep(0.55, 0.9, f);
  dens *= lit;

  // Light (premultiplied), and the thickest parts dim what's behind a touch
  vec3 rgb = col * dens;
  gl_FragColor = vec4(sqrt(clamp(rgb * ${BAKE_GAIN.toFixed(1)} / 4.0, 0.0, 1.0)), clamp(dens * thick * 0.35, 0.0, 0.5));
}
`;

/** Draws a baked sheet: decode, baked grain, dither. */
const SHOW_VERT = /* glsl */ `
varying vec2 vUv;
varying vec2 vSky;
void main() {
  vUv = uv;
  vSky = (modelMatrix * vec4(position, 1.0)).xy / ${SCALE.toFixed(1)};
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SHOW_FRAG = /* glsl */ `
uniform sampler2D uTex;
uniform sampler2D uGrain;
uniform float uIntensity;
uniform float uFreq;
uniform vec2 uGrainOff;
varying vec2 vUv;
varying vec2 vSky;
void main() {
  vec4 t = texture2D(uTex, vUv);
  vec3 rgb = t.rgb * t.rgb * (4.0 / ${BAKE_GAIN.toFixed(1)});
  // Detail finer than the bake resolves: the baked grain (its mipmaps fade
  // each octave out where it would be sub-pixel, so no shimmer zoomed out)
  float grain = texture2D(uGrain, vSky * uFreq * ${(10 / GRAIN_CELLS).toFixed(6)} + uGrainOff).r;
  rgb *= 0.45 + 1.1 * grain;
  float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(rgb * uIntensity + dither, t.a);
}
`;

/** Two sheets: [z, features per degree, brightness, seed]. The far one broader and dimmer. */
const SHEETS: [number, number, number, number][] = [
  [-3.4, 0.20, 0.70, 3.0],
  [-2.4, 0.34, 0.95, 11.0],
];

/** One sheet: baked once into a texture over the field, then drawn from it. */
function Sheet({ field, z, freq, bright, seed, order }: {
  field: SkyField; z: number; freq: number; bright: number; seed: number; order: number;
}) {
  const gl = useThree((s) => s.gl);
  const restores = useContextRestores(); // bake again after a WebGL context loss
  const w = (field.x1 - field.x0) * SCALE, h = (field.y1 - field.y0) * SCALE;
  const cx = ((field.x0 + field.x1) / 2) * SCALE, cy = ((field.y0 + field.y1) / 2) * SCALE;

  const target = useMemo(() => {
    const max = Math.min(BAKE_MAX, gl.capabilities.maxTextureSize);
    const k = max / Math.max(w, h);
    return new THREE.WebGLRenderTarget(Math.round(w * k), Math.round(h * k), {
      depthBuffer: false, generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    });
  }, [gl, w, h]);

  // Bake once its shader has compiled (render/bake): the sheet shader on the same plane, seen
  // square-on by an orthographic camera that fits it exactly
  useLayoutEffect(() => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: BAKE_FRAG,
      uniforms: {
        uFreq: { value: freq },
        uSeed: { value: new THREE.Vector2(seed * 13.1, seed * 7.7) },
      },
    });
    const plane = new THREE.Mesh(geo, mat);
    plane.position.set(cx, cy, 0);
    const scene = new THREE.Scene();
    scene.add(plane);
    const cam = new THREE.OrthographicCamera(cx - w / 2, cx + w / 2, cy + h / 2, cy - h / 2, -1, 1);
    // Once its shader has compiled (render/bake: no waiting on the driver at load)
    return bakeAsync(gl, scene, cam, target, () => { geo.dispose(); mat.dispose(); });
  }, [gl, target, w, h, cx, cy, freq, seed, restores]);
  useEffect(() => () => target.dispose(), [target]);

  const uniforms = useMemo(() => ({
    uTex: { value: target.texture },
    uGrain: { value: grainTexture() },
    uGrainOff: { value: new THREE.Vector2(seed * 0.137, seed * 0.291) },
    uIntensity: { value: bright },
    uFreq: { value: freq },
  }), [target, bright, freq, seed]);

  return (
    <mesh position={[cx, cy, z]} renderOrder={order} frustumCulled={false}>
      <planeGeometry args={[w, h]} />
      <shaderMaterial
        vertexShader={SHOW_VERT}
        fragmentShader={SHOW_FRAG}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        depthTest={false}
        blending={THREE.CustomBlending}
        blendEquation={THREE.AddEquation}
        blendSrc={THREE.OneFactor}
        blendDst={THREE.OneMinusSrcAlphaFactor}
      />
    </mesh>
  );
}

export default function Cirrus({ field, intensity = 1 }: { field: SkyField; intensity?: number }) {
  return (
    <group>
      {SHEETS.map(([z, freq, bright, seed], i) => (
        <Sheet key={i} field={field} z={z} freq={freq} bright={bright * intensity} seed={seed} order={-76 + i} />
      ))}
    </group>
  );
}

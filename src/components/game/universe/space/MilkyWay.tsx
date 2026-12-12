"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useContextRestores } from "../../render/contextRestore";
import { SkyField, GAME_UNITS_PER_DEGREE } from "../../sim/sky";
import { NOISE3 } from "../../render/glsl";
import { mulberry32 } from "../../fx/util";
import { bakeAsync } from "../../render/bake";

/**
 * The Milky Way behind the sky, placed by real galactic coordinates — in the
 * autumn field it runs from Aquila and Cygnus up through Cepheus, Cassiopeia
 * and Perseus.
 *
 * - Haze: a soft band along the galactic plane (a thin bright core in a broad
 *   glow), brighter toward the galactic centre, clumped, and cut by dust lanes
 *   — the Great Rift through Cygnus / Aquila among them.
 * - (The nebulae themselves are drawn by NebulaField, the cirrus by Cirrus.)
 * - A layer of faint unresolved stars, dense in the band and sparse away from
 *   it, filling out the catalogue stars (SkyStars) the way a dark sky does.
 *
 * Sky coordinates match the rest of the scene: x = -(raAdj * 15), y = dec in
 * degrees, × SCALE for world units.
 *
 * The haze never changes, so its (heavy, noise-built) shader runs once, into a
 * texture over the field, when the sky loads; each frame just draws that.
 */

const SCALE = GAME_UNITS_PER_DEGREE; // world units per degree
/** Baked haze texture: at most this many texels on its long side (it resolves the finest noise at ~2000+ over the field). */
const BAKE_MAX = 3072;
/** The bake stores sqrt(rgb × BAKE_GAIN) — more precision in the faint haze, room for the bright nebulae. */
const BAKE_GAIN = 0.5;
/** Just behind the catalogue stars (z −0.3 … −1.5), well short of real depth (see SkyStars). */
const HAZE_Z = -2.2;
const FAINT_Z = -1.9;

const D2R = Math.PI / 180;

/** Galactic latitude (degrees) of a sky point (ra, dec in degrees). */
const A_G = 192.85948 * D2R, SIN_DG = Math.sin(27.12825 * D2R), COS_DG = Math.cos(27.12825 * D2R);
function galacticB(ra: number, dec: number): number {
  const a = ra * D2R, d = dec * D2R;
  return Math.asin(Math.sin(d) * SIN_DG + Math.cos(d) * COS_DG * Math.cos(a - A_G)) / D2R;
}

// ─── Haze ────────────────────────────────────────────────────────────────────

const HAZE_VERT = /* glsl */ `
uniform float uScale;
varying vec2 vSky;
void main() {
  vSky = (modelMatrix * vec4(position, 1.0)).xy / uScale;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const HAZE_FRAG = /* glsl */ `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
// x², exact on every GPU: pow(x, 2.0) is undefined for x < 0 (NaN, drawn white, on some phones)
float sq(float x) { return x * x; }
varying vec2 vSky;

const float D2R = 0.01745329;

${NOISE3}
float fbm3(vec3 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise3(p); p = p * 2.03 + vec3(3.1, 1.7, 5.3); a *= 0.5; }
  return v;
}

void main() {
  float ra = -vSky.x, dec = vSky.y;
  if (dec > 90.0 || dec < -90.0) discard;
  float a = ra * D2R, d = dec * D2R;

  // Equatorial → galactic (J2000)
  float aG = 192.85948 * D2R, dG = 27.12825 * D2R, lN = 122.93192 * D2R;
  float ca = cos(a - aG);
  float b = asin(clamp(sin(d) * sin(dG) + cos(d) * cos(dG) * ca, -1.0, 1.0));
  float l = lN - atan(cos(d) * sin(a - aG), sin(d) * cos(dG) - cos(d) * sin(dG) * ca);
  float bd = b / D2R;
  float lc = atan(sin(l), cos(l));          // −π…π, 0 = galactic centre
  float ld = lc / D2R;
  // Noise on the galactic sphere (no seams)
  vec3 g = vec3(cos(b) * cos(l), cos(b) * sin(l), sin(b));

  // The band: thin bright core in a broad glow, brighter toward the centre
  float centre = 0.35 + 0.65 * exp(-sq(lc / 1.3));
  float clumps = fbm3(g * 7.0);
  float fine = fbm3(g * 24.0 + 4.0);
  float core = exp(-sq(bd / 4.5));
  float broad = exp(-sq(bd / 14.0));
  float glow = (0.75 * core * (0.4 + 1.1 * clumps) + 0.35 * broad * (0.6 + 0.6 * clumps)) * centre;
  glow *= 0.75 + 0.5 * fine;

  // Dust: dark filamentary lanes hugging the plane, and the Great Rift
  // (a dark lane just above the plane from Aquila to Cygnus, l ≈ 20…80°)
  float ridge = 1.0 - abs(fbm3(g * 11.0 + 7.0) * 2.0 - 1.0);
  float dust = smoothstep(0.55, 0.9, ridge) * exp(-sq(bd / 7.0));
  float rift = exp(-sq((bd - 1.5) / 3.0)) * smoothstep(12.0, 28.0, ld) * (1.0 - smoothstep(70.0, 88.0, ld));
  rift *= 0.55 + 0.6 * fbm3(g * 14.0 + 2.0);
  float dim = clamp(dust * 0.8 + rift, 0.0, 0.92);
  glow *= 1.0 - dim;

  // Colour: cool faint edges, warm creamy core
  vec3 col = mix(vec3(0.5, 0.56, 0.72), vec3(1.0, 0.9, 0.76), smoothstep(0.1, 0.6, core * clumps * 1.6));
  vec3 rgb = col * glow;

  gl_FragColor = vec4(sqrt(clamp(rgb * ${BAKE_GAIN.toFixed(2)}, 0.0, 1.0)), 1.0);
}
`;

/** Draws the baked haze: decode, scale, and a touch of dither against banding. */
const SHOW_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SHOW_FRAG = /* glsl */ `
uniform sampler2D uTex;
uniform float uIntensity;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(uTex, vUv).rgb;
  float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) / 255.0;
  gl_FragColor = vec4(c * c * (uIntensity / ${BAKE_GAIN.toFixed(2)}) + dither, 1.0);
}
`;

// ─── Faint stars ─────────────────────────────────────────────────────────────

const FAINT_VERT = /* glsl */ `
attribute float aBright;
attribute vec3 aColor;
uniform float uPixelRatio;
varying float vBright;
varying vec3 vColor;
void main() {
  vBright = aBright;
  vColor = aColor;
  gl_PointSize = (1.6 + 1.0 * aBright) * uPixelRatio;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FAINT_FRAG = /* glsl */ `
varying float vBright;
varying vec3 vColor;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float i = exp(-d * d * 3.0) * (0.16 + 0.4 * vBright);
  gl_FragColor = vec4(vColor * i, 1.0);
}
`;

/** Faint stars per square degree away from the band, and extra at its centre line. */
const FAINT_FLOOR = 2.0;
const FAINT_BAND = 30.0;
const FAINT_BAND_SIGMA = 7.0;

function buildFaintStars(field: SkyField): THREE.BufferGeometry {
  const rand = mulberry32(0x5eed5);
  const area = (field.x1 - field.x0) * (field.y1 - field.y0);
  const peak = FAINT_FLOOR + FAINT_BAND;
  const tries = Math.round(area * peak);
  const tints = [[0.8, 0.86, 1.0], [1.0, 0.97, 0.92], [1.0, 0.9, 0.78], [1.0, 0.82, 0.66]];
  // Straight into typed arrays (at most one star a try), trimmed after: it ran at load,
  // on the thread the Opening's bumper draws on (owner, 2026-12-09: the bumper stuck)
  const pos = new Float32Array(tries * 3), bright = new Float32Array(tries), col = new Float32Array(tries * 3);
  let n = 0;
  for (let k = 0; k < tries; k++) {
    const x = field.x0 + rand() * (field.x1 - field.x0);
    const y = field.y0 + rand() * (field.y1 - field.y0);
    if (y > 90 || y < -90) continue;
    // Equal area on the sky (the projection stretches toward the poles), denser in the band.
    // The draw that keeps it comes first: past cos(y) it fails whatever the band says, so
    // the galactic latitude (trig) is only worked out when it could pass; same stars as before
    const u = rand(), cy = Math.cos(y * D2R);
    if (u > cy) continue;
    const b = galacticB(-x, y);
    const density = FAINT_FLOOR + FAINT_BAND * Math.exp(-((b / FAINT_BAND_SIGMA) ** 2));
    if (u > cy * density / peak) continue;
    pos[n * 3] = x * SCALE; pos[n * 3 + 1] = y * SCALE; pos[n * 3 + 2] = FAINT_Z;
    bright[n] = rand() ** 3; // mostly very faint, a few less so
    const t = tints[Math.floor(rand() * tints.length)];
    col[n * 3] = t[0]; col[n * 3 + 1] = t[1]; col[n * 3 + 2] = t[2];
    n++;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos.slice(0, n * 3), 3));
  g.setAttribute("aBright", new THREE.BufferAttribute(bright.slice(0, n), 1));
  g.setAttribute("aColor", new THREE.BufferAttribute(col.slice(0, n * 3), 3));
  return g;
}

// ─── Component ───────────────────────────────────────────────────────────────

/** `field`: the part of the sky to cover (degrees). */
export default function MilkyWay({ field, intensity = 0.75 }: { field: SkyField; intensity?: number }) {
  const gl = useThree((s) => s.gl);
  const restores = useContextRestores(); // bake again after a WebGL context loss
  const faint = useMemo(() => buildFaintStars(field), [field]);
  useEffect(() => () => faint.dispose(), [faint]);

  const faintUniforms = useMemo(() => ({ uPixelRatio: { value: 1 } }), []);
  const faintMaterial = useRef<THREE.ShaderMaterial>(null);
  useFrame(() => {
    const u = faintMaterial.current?.uniforms;
    if (u) u.uPixelRatio.value = gl.getPixelRatio();
  });

  // The haze plane covers the field
  const w = (field.x1 - field.x0) * SCALE, h = (field.y1 - field.y0) * SCALE;
  const cx = (field.x0 + field.x1) / 2 * SCALE, cy = (field.y0 + field.y1) / 2 * SCALE;

  // Its texture, baked once its shader has compiled (render/bake): the haze shader on the same
  // plane, seen square-on by an orthographic camera that fits it exactly
  const target = useMemo(() => {
    const max = Math.min(BAKE_MAX, gl.capabilities.maxTextureSize);
    const k = max / Math.max(w, h);
    return new THREE.WebGLRenderTarget(Math.round(w * k), Math.round(h * k), {
      depthBuffer: false, generateMipmaps: false,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    });
  }, [gl, w, h]);
  useLayoutEffect(() => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.ShaderMaterial({
      vertexShader: HAZE_VERT,
      fragmentShader: HAZE_FRAG,
      uniforms: {
        uScale: { value: SCALE },
      },
    });
    const plane = new THREE.Mesh(geo, mat);
    plane.position.set(cx, cy, 0);
    const scene = new THREE.Scene();
    scene.add(plane);
    const cam = new THREE.OrthographicCamera(cx - w / 2, cx + w / 2, cy + h / 2, cy - h / 2, -1, 1);
    // Once its shader has compiled (render/bake: no waiting on the driver at load)
    return bakeAsync(gl, scene, cam, target, () => { geo.dispose(); mat.dispose(); });
  }, [gl, target, w, h, cx, cy, restores]);
  useEffect(() => () => target.dispose(), [target]);

  const showUniforms = useMemo(() => ({
    uTex: { value: target.texture },
    uIntensity: { value: intensity },
  }), [target, intensity]);

  return (
    <group>
      <mesh position={[cx, cy, HAZE_Z]} renderOrder={-80} frustumCulled={false}>
        <planeGeometry args={[w, h]} />
        <shaderMaterial
          vertexShader={SHOW_VERT}
          fragmentShader={SHOW_FRAG}
          uniforms={showUniforms}
          transparent
          depthWrite={false}
          depthTest={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <points geometry={faint} renderOrder={-70} frustumCulled={false}>
        <shaderMaterial
          ref={faintMaterial}
          vertexShader={FAINT_VERT}
          fragmentShader={FAINT_FRAG}
          uniforms={faintUniforms}
          transparent
          depthWrite={false}
          depthTest={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
}

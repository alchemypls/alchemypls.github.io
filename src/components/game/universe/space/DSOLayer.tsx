"use client";

import { useEffect, useLayoutEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useContextRestores } from "../../render/contextRestore";
import { useSurveyStore } from "@/store/surveyStore";
import { projectSky, GAME_UNITS_PER_DEGREE } from "../../sim/sky";
import { NOISE2, ROT2 } from "../../render/glsl";
import { sightLevel } from "./sightLevels";
import { bakeAsync } from "../../render/bake";

/**
 * The Messier objects of the autumn field (public/data/autumn_dsos.json) at
 * their true places, sizes and orientations, each drawn the way a deep,
 * true-colour image shows its kind:
 *
 * - galaxies: a warm bulge in a cooler disk; spirals get arms, dust lanes
 *   (strongest on the near side of an inclined disk, as in M31) and pink H II
 *   knots and blue young stars along the arms;
 * - globular clusters: a dense golden core resolving into stars at the edge;
 * - open clusters: only a faint unresolved glow — their bright members are
 *   real catalogue stars (SkyStars);
 * - planetary nebulae: an [OIII] teal core in an Hα-red shell, bipolar lobes;
 * - supernova remnants: orange Hα filaments round a blue synchrotron glow.
 *
 * Sizes are the catalogue major/minor axes (D25 for galaxies); the quads are
 * stretched by 1/cos(dec) to match the map projection of everything else.
 * Each is baked once into its own texture (they never change — only their
 * reveal), then drawn additively from it.
 */

// ─── Constants ────────────────────────────────────────────────────────────────

const SCALE = GAME_UNITS_PER_DEGREE; // world units per degree
/** Smallest semi-axis drawn (degrees) — keeps tiny objects a few pixels wide at play zoom. */
const MIN_SEMI_AXIS_DEG = 0.06;
/** The quad reaches this many semi-axes from the centre (room for halos). */
const QUAD_REACH = 1.6;
const TOTAL_CONSTELLATIONS = 13; // autumn constellation count in autumn_stars.tsx
const DSO_Z = -1.6;              // behind the catalogue stars, in front of nebulae / haze
/**
 * Fraction of constellations unlocked at which DSOs begin to appear / are fully
 * shown. REVEAL_START ≤ 0 → always fully visible (the real sky is always there).
 */
const REVEAL_START = 0.0;
const REVEAL_END = 1.0;
/** Bake resolution (texels per degree of true angle) and its limits. */
const BAKE_PX_PER_DEG = 256;
const BAKE_MIN = 32;
const BAKE_MAX = 2048;
/** The reveal uniform, one object shared by every DSO's material (there's one sky). */
const REVEAL = { value: 1 };

// ─── Types ────────────────────────────────────────────────────────────────────

export type DSOData = {
  name: string;
  messier: number | null;
  common: string[];
  ra: number;          // decimal hours
  dec: number;         // decimal degrees
  maj_ax: number | null; // arcminutes
  min_ax: number | null;
  pa: number;          // position angle, degrees from North
  type: string;        // Gx | GC | OC | PN | SNR | Neb
  hubble: string | null;
  vmag: number | null;
};

type BakeUniforms = {
  uPA: { value: number };
  uAxisRatio: { value: number };
  uReach: { value: number };
  uSeed: { value: number };
  uStyle: { value: number };
};

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Galaxy style for the shader: 0 elliptical, 1 early spiral (Sa/Sb, tight arms, big bulge), 2 late spiral (Sc+, open flocculent arms). */
function galaxyStyle(hubble: string | null): number {
  if (!hubble) return 1;
  if (/^(E|S0|dE)/.test(hubble)) return 0;
  if (/^S[ab]/.test(hubble)) return 1;
  return 2;
}

// ─── Shared GLSL ──────────────────────────────────────────────────────────────

/** Bake: the unit quad fills the target; vP in semi-major axes, true-angle orientation. */
const BAKE_VERT = /* glsl */ `
uniform float uReach;
varying vec2 vP;
void main() {
  vP = (uv * 2.0 - 1.0) * uReach;
  gl_Position = vec4(position.xy * 2.0, 0.0, 1.0);
}
`;

/** Show: the baked texture on the object's world quad. */
const SHOW_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SHOW_FRAG = /* glsl */ `
uniform sampler2D uTex;
uniform float uReveal;
uniform float uLevel; // dim until logged (sightLevels)
varying vec2 vUv;
void main() {
  vec3 t = texture2D(uTex, vUv).rgb;
  vec3 rgb = t * t * uReveal * uLevel;
  // Break up 8-bit banding in the faint outskirts (only where there's light)
  float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(rgb + dither * step(1e-4, max(max(rgb.r, rgb.g), rgb.b)), 1.0);
}
`;

const NOISE = /* glsl */ `
${NOISE2}
${ROT2}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = ROT * p * 2.03 + 17.1; a *= 0.5; }
  return v;
}
float ridged(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { float n = 1.0 - abs(noise(p) * 2.0 - 1.0); v += a * n * n; p = ROT * p * 2.1 + 5.3; a *= 0.5; }
  return v;
}
/** Long axis at position angle pa (north up, east left): returns (along, across). */
vec2 axes(vec2 p, float pa) {
  vec2 ax = vec2(-sin(pa), cos(pa));
  return vec2(dot(p, ax), dot(p, vec2(ax.y, -ax.x)));
}
/** Brightness roll-off that keeps hue. */
vec3 tone(vec3 c) {
  float m = max(max(c.r, c.g), c.b);
  return m > 1e-4 ? c * (1.0 - exp(-m * 1.2)) / (m * 1.2) * 1.2 : c;
}
/** Baked as sqrt(rgb): more of the 8 bits go to the faint glow. */
void emit(vec3 rgb) {
  gl_FragColor = vec4(sqrt(clamp(rgb, 0.0, 1.0)), 1.0);
}
`;

const HEADER = /* glsl */ `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform float uPA;
uniform float uAxisRatio;
uniform float uSeed;
uniform float uStyle;
varying vec2 vP;
${NOISE}
`;

// ─── Galaxy (Gx) ──────────────────────────────────────────────────────────────

const FRAG_GALAXY = /* glsl */ `
${HEADER}
void main() {
  vec2 a = axes(vP, uPA);
  float ratio = max(0.12, uAxisRatio);
  // Disk-plane coordinates (de-projected), and a rounder frame for the bulge
  vec2 d = vec2(a.x, a.y / ratio);
  float r = length(d);
  float rb = length(vec2(a.x, a.y / max(ratio, 0.65)));
  float theta = atan(d.y, d.x);
  vec2 s = d * 6.0 + uSeed;

  bool elliptical = uStyle < 0.5;
  bool late = uStyle > 1.5;

  float bulge = exp(-pow(rb / (late ? 0.05 : 0.12), 0.55) * 2.0);
  float disk = exp(-r / (elliptical ? 0.3 : (late ? 0.4 : 0.34)));

  vec3 col; float lum; float tau = 0.0;
  if (elliptical) {
    lum = 1.4 * bulge + 0.55 * disk;
    col = vec3(1.0, 0.86, 0.68);
  } else {
    // Logarithmic arms (two), roughened by noise; late types more open and patchy
    float pitch = late ? 0.42 : 0.22;
    float warp = fbm(s * 0.8) - 0.5;
    float phase = 2.0 * (theta - log(max(r, 0.02)) / tan(pitch)) + warp * (late ? 4.0 : 3.2);
    float arm = pow(0.5 + 0.5 * cos(phase), late ? 2.0 : 3.0);
    float clumps = fbm(s * 2.5);
    arm *= late ? (0.4 + 1.2 * clumps) : (0.7 + 0.6 * clumps);
    float inDisk = smoothstep(0.08, 0.25, r) * (1.0 - smoothstep(0.85, 1.25, r));

    // Dust lanes on the inner edge of the arms; strongest on the near side (one side of the minor axis)
    float lane = pow(0.5 + 0.5 * cos(phase + 0.9), 4.0) * (0.5 + ridged(s * 1.6));
    float nearSide = mix(0.45, 1.5, smoothstep(-0.05, 0.05, a.y));
    tau = lane * inDisk * nearSide * (late ? 0.6 : 1.4);

    lum = (late ? 0.7 : 1.6) * bulge + disk * (0.55 + 1.0 * arm * inDisk);
    vec3 bulgeCol = vec3(1.0, 0.86, 0.66);
    vec3 armCol = vec3(0.68, 0.78, 1.0);
    col = mix(armCol, bulgeCol, smoothstep(0.15, 0.7, bulge / (bulge + disk * 0.6 + 1e-4)));

    // H II knots: pink, on the arms
    float knots = smoothstep(0.78, 0.95, noise(s * 9.0 + 3.0)) * arm * inDisk;
    col = mix(col, vec3(1.0, 0.45, 0.6), clamp(knots * 1.5, 0.0, 0.7));
    lum += knots * disk * 0.8;
  }

  float fade = 1.0 - smoothstep(1.0, 1.45, r);
  // Dust reddens before it darkens
  vec3 ext = exp(-tau * vec3(0.8, 1.0, 1.25));
  emit(tone(col * lum * ext * 1.25) * fade);
}
`;

// ─── Globular cluster (GC) ────────────────────────────────────────────────────

const FRAG_GC = /* glsl */ `
${HEADER}
void main() {
  float r = length(vP);
  float core = exp(-r * r * 14.0);
  float halo = exp(-r * 2.6) * 0.5;
  // Resolved stars toward the edge: sparse bright cells
  vec2 g = vP * 34.0 + uSeed;
  vec2 cell = floor(g);
  float pick = step(0.86, hash(cell));
  vec2 c = cell + 0.25 + 0.5 * vec2(hash(cell + 7.1), hash(cell + 3.3));
  float star = pick * exp(-dot(g - c, g - c) * 9.0) * exp(-r * r * 1.4) * 1.4;
  vec3 col = mix(vec3(1.0, 0.92, 0.8), vec3(1.0, 0.8, 0.52), exp(-r * r * 10.0));
  float fade = 1.0 - smoothstep(1.0, 1.5, r);
  emit(tone(col * (core * 1.4 + halo + star)) * fade);
}
`;

// ─── Open cluster (OC) ────────────────────────────────────────────────────────

const FRAG_OC = /* glsl */ `
${HEADER}
void main() {
  float r = length(vP);
  float glow = exp(-r * r * 1.8) * 0.06 * (0.7 + 0.6 * fbm(vP * 4.0 + uSeed));
  emit(vec3(0.78, 0.86, 1.0) * glow);
}
`;

// ─── Planetary nebula (PN) ────────────────────────────────────────────────────

const FRAG_PN = /* glsl */ `
${HEADER}
// x², exact on every GPU: pow(x, 2.0) is undefined for x < 0 (NaN, drawn white, on some phones)
float sq(float x) { return x * x; }
void main() {
  vec2 a = axes(vP, uPA);
  vec2 s = vP * 5.0 + uSeed;
  float n = fbm(s);
  float r = length(vec2(a.x, a.y / 0.8)) + (n - 0.5) * 0.25;
  float shell = exp(-sq((r - 0.75) / 0.18));
  // Bipolar lobes along the long axis, pinched at the waist
  float lobes = exp(-sq(abs(a.x) - 0.45) * 9.0) * exp(-a.y * a.y * 5.0) * smoothstep(0.0, 0.3, abs(a.x));
  float core = exp(-r * r * 6.0);
  vec3 rgb = vec3(0.95, 0.3, 0.38) * (shell * 0.9 + lobes * 0.4) * (0.6 + 0.8 * n)
           + vec3(0.25, 0.85, 0.8) * (core * 0.9 + lobes * 0.6);
  float fade = 1.0 - smoothstep(1.1, 1.5, length(vP));
  emit(tone(rgb) * fade);
}
`;

// ─── Supernova remnant (SNR) / generic nebula ─────────────────────────────────

const FRAG_SNR = /* glsl */ `
${HEADER}
// x², exact on every GPU: pow(x, 2.0) is undefined for x < 0 (NaN, drawn white, on some phones)
float sq(float x) { return x * x; }
void main() {
  vec2 a = axes(vP, uPA);
  vec2 d = vec2(a.x, a.y / max(0.3, uAxisRatio));
  vec2 s = vP * 4.0 + uSeed;
  float warp = fbm(s);
  float r = length(d) + (warp - 0.5) * 0.3;
  float env = exp(-r * r * 2.2);
  float fil = ridged(s * 1.5 + warp * 2.0);
  vec3 rgb = vec3(0.95, 0.45, 0.2) * env * sq(fil) * 1.3
           + vec3(0.45, 0.65, 1.0) * exp(-r * r * 4.0) * 0.45;
  float fade = 1.0 - smoothstep(1.1, 1.5, length(vP));
  emit(tone(rgb) * fade);
}
`;

// ─── Shader map ───────────────────────────────────────────────────────────────

const FRAG_BY_TYPE: Record<string, string> = {
  Gx: FRAG_GALAXY,
  GC: FRAG_GC,
  OC: FRAG_OC,
  "OC+N": FRAG_OC,
  PN: FRAG_PN,
  SNR: FRAG_SNR,
  Neb: FRAG_SNR,
  Star: FRAG_GC,
};

// ─── DSOLayer ─────────────────────────────────────────────────────────────────

interface DSOItem {
  key: string;
  /** Its sight id for C.O.R and the Index ("M31"), or its name. */
  sight: string;
  x: number;
  y: number;
  sx: number;
  sy: number;
  frag: string;
  uniforms: BakeUniforms;
  /** Bake size, texels (square: the quad is square in true angle). */
  px: number;
}

/** One object: baked once, then drawn from its texture. */
function DSOPatch({ it }: { it: DSOItem }) {
  const gl = useThree((s) => s.gl);
  const restores = useContextRestores(); // bake again after a WebGL context loss
  const target = useMemo(() => {
    const px = Math.min(it.px, gl.capabilities.maxTextureSize);
    return new THREE.WebGLRenderTarget(px, px, {
      depthBuffer: false, generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    });
  }, [gl, it]);

  useLayoutEffect(() => {
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.ShaderMaterial({
      vertexShader: BAKE_VERT, fragmentShader: it.frag, uniforms: it.uniforms,
      depthTest: false, depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(mesh);
    // Once its shader has compiled (render/bake: no waiting on the driver at load)
    return bakeAsync(gl, scene, new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1), target, () => { geo.dispose(); mat.dispose(); });
  }, [gl, target, it, restores]);
  useEffect(() => () => target.dispose(), [target]);

  const uniforms = useMemo(() => ({ uTex: { value: target.texture }, uReveal: REVEAL, uLevel: sightLevel(it.sight) }), [target, it]);

  return (
    <mesh position={[it.x, it.y, DSO_Z]} scale={[it.sx, it.sy, 1]} renderOrder={-62}>
      <planeGeometry args={[1, 1]} />
      <shaderMaterial
        vertexShader={SHOW_VERT}
        fragmentShader={SHOW_FRAG}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        depthTest={false}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  );
}

export default function DSOLayer({ dsos }: { dsos: DSOData[] }) {
  const items = useMemo(() => dsos.map((dso, i): DSOItem => {
    const semiDeg = Math.max(((dso.maj_ax ?? 5) / 2) / 60, MIN_SEMI_AXIS_DEG);
    const ratio = dso.min_ax != null && dso.maj_ax != null && dso.maj_ax > 0 ? dso.min_ax / dso.maj_ax : 1;
    const p = projectSky(dso.ra, dso.dec, SCALE);
    const sizeDeg = 2 * QUAD_REACH * semiDeg;
    const size = sizeDeg * SCALE;
    return {
      key: dso.name,
      sight: dso.messier != null ? `M${dso.messier}` : dso.name,
      x: p.x, y: p.y,
      // The map projection stretches RA by 1/cos(dec)
      sx: size / Math.max(0.05, Math.cos((dso.dec * Math.PI) / 180)),
      sy: size,
      frag: FRAG_BY_TYPE[dso.type] ?? FRAG_SNR,
      uniforms: {
        uPA: { value: ((dso.pa ?? 0) * Math.PI) / 180 },
        uAxisRatio: { value: ratio },
        uReach: { value: QUAD_REACH },
        uSeed: { value: (i + 1) * 17.31 },
        uStyle: { value: dso.type === "Gx" ? galaxyStyle(dso.hubble) : 0 },
      },
      px: Math.max(BAKE_MIN, Math.min(BAKE_MAX, Math.round(sizeDeg * BAKE_PX_PER_DEG))),
    };
  }), [dsos]);

  useFrame(() => {
    REVEAL.value = REVEAL_START <= 0 ? 1 : smoothstep(REVEAL_START, REVEAL_END, useSurveyStore.getState().unlockedConstellations.length / TOTAL_CONSTELLATIONS);
  });

  if (items.length === 0) return null;

  return (
    <group>
      {items.map((it) => <DSOPatch key={it.key} it={it} />)}
    </group>
  );
}

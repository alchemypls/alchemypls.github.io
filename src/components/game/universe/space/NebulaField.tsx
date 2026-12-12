"use client";

import { useEffect, useLayoutEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useContextRestores } from "../../render/contextRestore";
import { projectSky, GAME_UNITS_PER_DEGREE } from "../../sim/sky";
import { NOISE2_QUINTIC, ROT2 } from "../../render/glsl";
import { sightLevel } from "./sightLevels";
import { bakeAsync } from "../../render/bake";

/**
 * The real nebulae of the autumn field, at their true places and sizes, drawn
 * the way a deep, true-colour astrophotograph shows them:
 *
 * - Hα / Hβ emission (ionised hydrogen) — the deep pink-red of most H II regions;
 * - [OIII] emission — teal, where the gas is hottest (near the exciting stars,
 *   the Veil's shock fronts, planetary nebula cores);
 * - reflection nebulae — blue starlight scattered off dust (Pleiades, NGC 1333);
 * - dust — dark lanes and globules that *absorb* what's behind them (haze and
 *   faint stars) and the nebula's own light, faintly lit brown at their edges.
 *
 * Each nebula is a handful of hand-placed components (an emission body, a dark
 * lane, a shock shell…) roughly following the real object's shape, given
 * structure by domain-warped noise (billowing clouds) and ridged noise
 * (filaments, ionisation fronts).
 *
 * The structure never changes, so each nebula's (heavy) shader runs once when
 * the sky loads, into its own texture at play-zoom resolution; each frame just
 * draws those. Drawn after the Milky Way haze and faint stars and before the
 * catalogue stars, with premultiplied blending: rgb adds light, alpha dims
 * what's already there (the dust).
 */

const SCALE = GAME_UNITS_PER_DEGREE; // world units per degree
/** Bake resolution: texels per degree of sky (the play camera shows ~144 px/deg). */
const BAKE_PX_PER_DEG = 120;
const BAKE_MAX = 2048;
/** The bake stores sqrt(rgb × BAKE_GAIN) — precision in the faint wisps, headroom in the bright cores. */
const BAKE_GAIN = 0.5;
/** Behind the catalogue stars (z −0.3 … −1.5), in front of the haze (−2.2) and faint stars (−1.9). */
const NEBULA_Z = -2.0;

// ─── Catalogue ───────────────────────────────────────────────────────────────

/** Component kinds (match the shader). */
const HA = 0, OIII = 1, DUST = 2, REFL = 3, HA_SHELL = 4, OIII_SHELL = 5;

/**
 * A component, in degrees of true angle from the nebula's centre, oriented as
 * on screen (dx > 0 = west = right, dy > 0 = north = up):
 * [kind, dx, dy, r, q, pa, amp, w]
 * - clouds (HA / OIII / DUST / REFL): an ellipse of semi-major axis r and
 *   axis ratio q, its long axis at position angle pa (° from north toward east);
 * - shells: a ring of radius r and relative width w; q (0…1) concentrates it
 *   into two opposite arcs along pa.
 */
type Comp = [kind: number, dx: number, dy: number, r: number, q: number, pa: number, amp: number, w?: number];

interface Nebula {
  name: string;
  /** Centre, degrees. */
  ra: number;
  dec: number;
  /** Noise features per degree — the scale of the billows and filaments. */
  freq: number;
  comps: Comp[];
}

const MAX_COMPS = 8;

/** The baked box fades out from this fraction of its half-size (see the shader) — content must end inside it. */
const FADE_START = 0.75;

/**
 * Half-size of a nebula's baked box (degrees, x and y): every component's
 * reach — clouds to ~2.1 r once the warp has pushed their edges out, shells
 * to their outer edge — kept inside the box's fade.
 */
export function bakeExtent(neb: Nebula): { ex: number; ey: number } {
  let ex = 0, ey = 0;
  for (const [kind, dx, dy, r, , , , w = 0.15] of neb.comps) {
    const reach = kind >= HA_SHELL ? r * (1.6 + 2 * w) : r * 2.1;
    ex = Math.max(ex, Math.abs(dx) + reach);
    ey = Math.max(ey, Math.abs(dy) + reach);
  }
  return { ex: ex / FADE_START, ey: ey / FADE_START };
}

export const NEBULAE: Nebula[] = [
  {
    // NGC 7000 + IC 5070 — the continent and the pelican, split by the dark
    // cloud LDN 935 (which also makes the "Gulf of Mexico")
    name: "North America & Pelican", ra: 313.8, dec: 44.2, freq: 1.7,
    comps: [
      [HA, 0, 0, 2.0, 0.8, 20, 0.22],
      [HA, -0.7, 0.05, 1.2, 0.85, 20, 1.0],
      [HA, -0.25, -0.75, 0.45, 0.6, 150, 0.7],
      [HA, 0.85, 0.2, 0.55, 0.7, 140, 0.8],
      [OIII, 0.45, 0.15, 0.7, 0.6, 140, 0.28],
      [DUST, 0.12, 0.05, 0.95, 0.25, 10, 1.7],
      [DUST, -0.12, -0.5, 0.42, 0.6, 60, 1.3],
      [DUST, 1.3, -0.2, 0.7, 0.5, 30, 0.8],
    ],
  },
  {
    // The Veil (Cygnus Loop) — a supernova shock shell; brightest in the
    // eastern (NGC 6992) and western (NGC 6960) arcs, Pickering's Triangle between
    name: "Veil", ra: 312.75, dec: 30.7, freq: 2.2,
    comps: [
      [OIII_SHELL, 0, 0, 1.35, 0.85, 95, 1.1, 0.08],
      [HA_SHELL, 0, 0, 1.42, 0.85, 95, 0.8, 0.07],
      [OIII, 0.15, 0.55, 0.45, 0.5, 150, 0.25],
      [HA, 0, 0, 1.2, 1.0, 0, 0.08],
    ],
  },
  {
    // IC 1396 — a large H II region round HD 206267, with the Elephant's
    // Trunk globule (IC 1396A) bright-rimmed on its west side
    name: "Elephant's Trunk", ra: 324.75, dec: 57.5, freq: 1.8,
    comps: [
      [HA, 0, 0, 1.5, 0.9, 0, 0.7],
      [HA_SHELL, 0, 0, 1.35, 0.3, 30, 0.55, 0.16],
      [OIII, 0, 0, 0.6, 1.0, 0, 0.22],
      [HA, 0.65, 0, 0.6, 0.35, 75, 0.6],
      [DUST, 0.7, 0, 0.5, 0.2, 75, 2.4],
      [DUST, -0.9, 0.9, 0.55, 0.6, 20, 1.1],
      [DUST, 0.4, -1.1, 0.5, 0.5, 120, 0.9],
    ],
  },
  {
    // Sh2-129 (Flying Bat) with the faint [OIII] bipolar Ou4 (Giant Squid) inside
    name: "Flying Bat & Squid", ra: 318.4, dec: 59.9, freq: 1.8,
    comps: [
      [HA, 0, 0, 1.2, 0.6, 60, 0.45],
      [HA_SHELL, 0, 0, 1.0, 0.6, 150, 0.3, 0.2],
      [OIII, 0, 0, 0.6, 0.35, 0, 0.3],
      [DUST, -0.6, -0.5, 0.5, 0.5, 30, 0.7],
    ],
  },
  {
    // Cocoon (IC 5146): a small glowing knot at the end of the long dark
    // filament Barnard 168
    name: "Cocoon", ra: 328.4, dec: 47.27, freq: 3.0,
    comps: [
      [HA, 0, 0, 0.14, 0.9, 0, 1.3],
      [REFL, 0, 0, 0.18, 0.9, 0, 0.4],
      [DUST, 0.75, 0.05, 0.85, 0.12, 100, 2.0],
      [DUST, 0.15, 0, 0.3, 0.6, 0, 0.6],
    ],
  },
  {
    // Cave Nebula (Sh2-155): bright-rimmed emission against dark cloud
    name: "Cave", ra: 344.0, dec: 62.6, freq: 3.2,
    comps: [
      [HA, 0, 0, 0.4, 0.7, 30, 0.75],
      [REFL, 0.1, 0.1, 0.2, 0.8, 0, 0.3],
      [DUST, -0.32, 0, 0.38, 0.5, 20, 1.3],
    ],
  },
  {
    // Bubble (NGC 7635), blown by a massive star, beside the Lobster Claw (Sh2-157)
    name: "Bubble & Lobster Claw", ra: 349.4, dec: 60.9, freq: 3.0,
    comps: [
      [HA_SHELL, -0.39, 0.3, 0.06, 0.2, 40, 1.6, 0.25],
      [OIII, -0.39, 0.3, 0.05, 1.0, 0, 0.8],
      [HA, -0.39, 0.3, 0.3, 0.8, 0, 0.45],
      [HA, 0.4, -0.45, 0.5, 0.5, 30, 0.5],
      [DUST, 0.1, -0.1, 0.35, 0.4, 120, 0.7],
    ],
  },
  {
    // NGC 7822 / Cederblad 214 (Sh2-171): emission with dark pillars
    name: "NGC 7822", ra: 0.9, dec: 67.2, freq: 2.4,
    comps: [
      [HA, 0, 0, 0.8, 0.45, 90, 0.6],
      [OIII, 0.1, 0, 0.45, 0.6, 90, 0.25],
      [HA_SHELL, 0, -0.1, 0.55, 0.5, 0, 0.35, 0.25],
      [DUST, 0.3, -0.4, 0.28, 0.35, 10, 1.3],
      [DUST, -0.35, -0.35, 0.22, 0.4, 170, 1.1],
    ],
  },
  {
    // Pacman (NGC 281): a round H II region with a dark wedge for a mouth
    name: "Pacman", ra: 13.2, dec: 56.6, freq: 5.0,
    comps: [
      [HA, 0, 0, 0.3, 0.9, 0, 1.0],
      [OIII, 0.02, 0.03, 0.12, 1.0, 0, 0.3],
      [DUST, 0.08, -0.08, 0.13, 0.5, 45, 2.2],
      [DUST, -0.1, -0.2, 0.12, 0.3, 100, 1.2],
    ],
  },
  {
    // IC 63 / IC 59 (Ghost of Cassiopeia), lit by γ Cas: red on the near side, blue beyond
    name: "Ghost of Cassiopeia", ra: 14.18, dec: 60.72, freq: 6.0,
    comps: [
      [HA, -0.3, 0.2, 0.15, 0.5, 60, 0.8],
      [REFL, 0.1, 0.4, 0.15, 0.6, 20, 0.6],
      [DUST, -0.36, 0.24, 0.12, 0.5, 60, 0.8],
    ],
  },
  {
    // Heart (IC 1805): a shell hollowed by the winds of its cluster (Mel 15),
    // with the Fish Head (IC 1795) on its west
    name: "Heart", ra: 38.2, dec: 61.45, freq: 2.0,
    comps: [
      [HA, 0, 0, 1.0, 0.9, 0, 0.4],
      [HA_SHELL, 0, 0, 0.85, 0.3, 120, 0.85, 0.22],
      [HA, 0.6, 0.55, 0.3, 0.8, 0, 0.55],
      [OIII, 0.6, 0.55, 0.15, 1.0, 0, 0.2],
      [OIII, 0, 0, 0.5, 1.0, 0, 0.15],
      [DUST, 0.45, 0.85, 0.25, 0.5, 80, 0.9],
    ],
  },
  {
    // Soul (IC 1848): elongated shell with dark pillars at its rim
    name: "Soul", ra: 42.8, dec: 60.4, freq: 2.0,
    comps: [
      [HA, 0, 0, 1.0, 0.6, 60, 0.5],
      [HA_SHELL, 0, 0, 0.7, 0.4, 150, 0.6, 0.25],
      [OIII, 0, 0, 0.4, 0.7, 60, 0.15],
      [DUST, 0.55, 0.35, 0.22, 0.4, 20, 1.2],
      [DUST, -0.6, -0.3, 0.2, 0.4, 160, 1.1],
    ],
  },
  {
    // California (NGC 1499): a long, thin H II ribbon lit by ξ Per
    name: "California", ra: 60.2, dec: 36.4, freq: 2.0,
    comps: [
      [HA, 0, 0, 1.5, 0.28, 125, 0.95],
      [HA, -0.4, 0.15, 0.6, 0.35, 125, 0.4],
      [DUST, 0, -0.35, 1.5, 0.3, 125, 0.5],
      [DUST, 0.5, 0.45, 0.6, 0.3, 125, 0.5],
    ],
  },
  {
    // Pleiades: blue reflection off a dust cloud the cluster is drifting
    // through, brightest round Merope
    name: "Pleiades", ra: 56.75, dec: 24.12, freq: 3.0,
    comps: [
      [REFL, 0, 0, 1.1, 0.85, 0, 0.3],
      [REFL, 0.15, -0.17, 0.3, 0.8, 30, 0.7],
      [REFL, 0.27, 0.25, 0.15, 0.8, 0, 0.5],
      [REFL, 0.48, 0, 0.15, 0.8, 0, 0.45],
      [REFL, -0.11, 0, 0.16, 0.8, 0, 0.45],
      [DUST, 0, 0, 1.4, 0.7, 120, 0.22],
    ],
  },
  {
    // Perseus molecular cloud: dark, with the reflection nebulae NGC 1333 and IC 348
    name: "Perseus cloud", ra: 54.5, dec: 31.5, freq: 1.5,
    comps: [
      [DUST, 0, 0, 2.5, 0.35, 60, 0.9],
      [DUST, 1.5, -0.2, 0.7, 0.5, 30, 0.7],
      [REFL, 1.85, -0.2, 0.15, 0.8, 0, 0.6],
      [HA, 1.8, -0.25, 0.08, 0.8, 0, 0.4],
      [REFL, -1.35, 0.65, 0.2, 0.8, 0, 0.5],
    ],
  },
  {
    // Taurus molecular cloud: the dark lanes of Barnard 7, 18, 19, 22…
    name: "Taurus dark clouds", ra: 67.0, dec: 26.5, freq: 1.2,
    comps: [
      [DUST, 0, 0, 2.8, 0.25, 125, 1.0],
      [DUST, 1.8, 1.0, 1.6, 0.3, 100, 0.8],
      [DUST, -1.2, -1.2, 1.2, 0.3, 140, 0.7],
    ],
  },
  {
    // Helix (NGC 7293): the nearest bright planetary nebula — a red ring
    // round a teal core, seen nearly face-on
    name: "Helix", ra: 337.41, dec: -20.84, freq: 22.0,
    comps: [
      [HA_SHELL, 0, 0, 0.11, 0.25, 130, 1.4, 0.35],
      [OIII, 0, 0, 0.075, 0.9, 0, 0.9],
      [HA_SHELL, 0, 0, 0.17, 0.4, 40, 0.3, 0.18],
    ],
  },
];

// ─── Shaders ─────────────────────────────────────────────────────────────────

const BAKE_VERT = /* glsl */ `
uniform vec2 uExtent;
varying vec2 vP;
void main() {
  vP = uv * 2.0 * uExtent - uExtent;   // degrees from the centre
  gl_Position = vec4(position.xy * 2.0, 0.0, 1.0);
}
`;

const BAKE_FRAG = /* glsl */ `
precision highp float;
// x², exact on every GPU: pow(x, 2.0) is undefined for x < 0 (NaN, drawn white, on some phones)
float sq(float x) { return x * x; }
varying vec2 vP;
uniform vec2 uExtent;
uniform float uFreq;
uniform vec2 uSeed;
uniform int uCount;
uniform vec4 uA[${MAX_COMPS}];   // dx, dy, r, q
uniform vec4 uB[${MAX_COMPS}];   // pa (rad), kind, amp, w

${NOISE2_QUINTIC}
${ROT2}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 6; i++) { v += a * noise(p); p = ROT * p * 2.03 + 17.1; a *= 0.5; }
  return v;
}
/** Sharp creases where the noise crosses its middle — filaments and fronts. */
float ridged(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) {
    float n = 1.0 - abs(noise(p) * 2.0 - 1.0);
    v += a * n * n;
    p = ROT * p * 2.1 + 5.3; a *= 0.5;
  }
  return v;
}

void main() {
  vec2 p = vP;
  vec2 s = p * uFreq + uSeed;

  // Domain warping: billows folded into billows
  vec2 q = vec2(fbm(s), fbm(s + vec2(5.2, 1.3)));
  vec2 w = vec2(fbm(s + 3.5 * q + vec2(1.7, 9.2)), fbm(s + 3.5 * q + vec2(8.3, 2.8)));
  float cloud = fbm(s + 3.0 * w);                         // ~0.2…0.8
  float fil = ridged(s * 1.6 + 2.0 * w);                  // filaments
  float dustN = ridged(s * 1.3 + 2.5 * q + 11.0);         // dark lanes
  // Puffs and voids, contrast-stretched
  float c = smoothstep(0.25, 0.75, cloud);

  // Every outline is drawn in warped coordinates — a fixed wander in degrees,
  // so long thin clouds get ragged edges too, not just round ones
  vec2 pw = p + (q - 0.5) * (2.6 / uFreq) + (w - 0.5) * (1.2 / uFreq);

  float ha = 0.0, o3 = 0.0, refl = 0.0, tau = 0.0;
  for (int i = 0; i < ${MAX_COMPS}; i++) {
    if (i >= uCount) break;
    vec4 A = uA[i], B = uB[i];
    vec2 d = pw - A.xy;
    // Long axis at position angle pa (north = up, east = left)
    vec2 ax = vec2(-sin(B.x), cos(B.x));
    float u = dot(d, ax), v = dot(d, vec2(ax.y, -ax.x));
    int kind = int(B.y + 0.5);
    float amp = B.z;

    if (kind >= 4) {
      // Shell: a ring, ragged by the noise, gathered into arcs along pa
      float e = length(d) / A.z + (cloud - 0.5) * 0.3;
      float ring = exp(-sq((e - 1.0) / max(B.w, 0.01)));
      float arcs = mix(1.0, sq(abs(u) / max(length(d), 1e-4)), A.w);
      arcs *= smoothstep(0.35, 0.6, q.y);   // gaps where the shock has faded
      float br = ring * arcs * amp * (0.25 + 1.3 * fil * fil + 0.5 * c);
      if (kind == 4) ha += br; else o3 += br;
    } else {
      // Cloud: an ellipse whose edge is broken up by the warp
      float e = length(vec2(u, v / max(A.w, 0.05))) / A.z;
      e += (cloud - 0.5) * 0.7 + (q.x - 0.5) * 0.8;
      float env = exp(-max(e, 0.0) * max(e, 0.0) * 2.2);
      if (kind == ${HA}) ha += amp * env * (0.3 + 1.2 * c * c + 0.8 * fil * c);
      else if (kind == ${OIII}) o3 += amp * env * (0.3 + 1.0 * c + 0.5 * fil);
      else if (kind == ${DUST}) tau += amp * env * (0.15 + 1.6 * dustN * dustN + 0.4 * c);
      else refl += amp * env * (0.25 + 1.1 * c + 0.6 * fil);
    }
  }

  // Large-scale patchiness — no nebula is evenly lit
  float patchy = 0.5 + 0.9 * smoothstep(0.3, 0.7, q.x * 0.6 + cloud * 0.4);
  ha *= patchy; o3 *= patchy; refl *= patchy;

  // Fade to nothing well inside the box: rounded and ragged, never a straight edge
  vec2 b = abs(p) / uExtent;
  float edge = 1.0 - smoothstep(${FADE_START.toFixed(2)}, 0.97, max(b.x, b.y) + (cloud - 0.5) * 0.1);
  ha *= edge; o3 *= edge; refl *= edge; tau *= edge;

  // True-colour palette: Hα+Hβ pink-red, [OIII] teal, scattered starlight blue
  vec3 emit = ha * vec3(0.95, 0.27, 0.36) + o3 * vec3(0.22, 0.72, 0.70) + refl * vec3(0.40, 0.56, 1.0);
  // The dust is partly in front of the gas; its edges are faintly lit brown
  emit *= exp(-tau * 0.65);
  emit += vec3(0.20, 0.14, 0.10) * 0.05 * tau * exp(-tau * 0.8);
  // Roll off the bright cores by brightness, keeping hue (no clipping to white)
  float peak = max(max(emit.r, emit.g), emit.b);
  emit *= peak > 1e-4 ? 1.6 * (1.0 - exp(-peak / 1.6)) / peak : 1.0;
  float absorb = 1.0 - exp(-tau * 0.8);

  gl_FragColor = vec4(sqrt(clamp(emit * ${BAKE_GAIN.toFixed(2)}, 0.0, 1.0)), absorb);
}
`;

/** Maps each world point back to its true-angle offset from the nebula centre, and draws the baked texel there. */
const SHOW_VERT = /* glsl */ `
varying vec2 vSky;
void main() {
  vSky = (modelMatrix * vec4(position, 1.0)).xy / ${SCALE.toFixed(1)};
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SHOW_FRAG = /* glsl */ `
uniform sampler2D uTex;
uniform vec2 uCentre;   // ra, dec (degrees)
uniform vec2 uExtent;
uniform float uIntensity;
uniform float uLevel; // dim until logged (sightLevels)
varying vec2 vSky;
void main() {
  float ra = -vSky.x, dec = vSky.y;
  float dra = mod(ra - uCentre.x + 180.0, 360.0) - 180.0;
  vec2 p = vec2(-dra * cos(radians(dec)), dec - uCentre.y);
  vec2 uv = p / (2.0 * uExtent) + 0.5;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;
  vec4 t = texture2D(uTex, uv);
  vec3 emit = t.rgb * t.rgb * (uIntensity / ${BAKE_GAIN.toFixed(2)});
  float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  // Premultiplied: rgb adds light, alpha dims what's behind
  gl_FragColor = vec4(emit + dither, t.a) * uLevel;
}
`;

// ─── Components ──────────────────────────────────────────────────────────────

function NebulaPatch({ neb, seed, intensity }: { neb: Nebula; seed: number; intensity: number }) {
  const gl = useThree((s) => s.gl);
  const restores = useContextRestores(); // bake again after a WebGL context loss
  const { ex, ey } = useMemo(() => bakeExtent(neb), [neb]);

  const target = useMemo(() => {
    const max = Math.min(BAKE_MAX, gl.capabilities.maxTextureSize);
    const k = Math.min(BAKE_PX_PER_DEG, max / (2 * Math.max(ex, ey)));
    const rt = new THREE.WebGLRenderTarget(
      Math.max(16, Math.round(2 * ex * k)),
      Math.max(16, Math.round(2 * ey * k)),
      { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter },
    );
    return rt;
  }, [gl, ex, ey]);

  useLayoutEffect(() => {
    const comps = neb.comps.slice(0, MAX_COMPS);
    const A = Array.from({ length: MAX_COMPS }, (_, i) => {
      const c = comps[i];
      return c ? new THREE.Vector4(c[1], c[2], c[3], c[4]) : new THREE.Vector4();
    });
    const B = Array.from({ length: MAX_COMPS }, (_, i) => {
      const c = comps[i];
      return c ? new THREE.Vector4((c[5] * Math.PI) / 180, c[0], c[6], c[7] ?? 0.15) : new THREE.Vector4();
    });
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.ShaderMaterial({
      vertexShader: BAKE_VERT,
      fragmentShader: BAKE_FRAG,
      uniforms: {
        uExtent: { value: new THREE.Vector2(ex, ey) },
        uFreq: { value: neb.freq },
        uSeed: { value: new THREE.Vector2(seed * 37.1, seed * 11.7) },
        uCount: { value: comps.length },
        uA: { value: A },
        uB: { value: B },
      },
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(mesh);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
    // Once its shader has compiled (render/bake: no waiting on the driver at load)
    return bakeAsync(gl, scene, cam, target, () => { geo.dispose(); mat.dispose(); });
  }, [gl, target, neb, seed, ex, ey, restores]);
  useEffect(() => () => target.dispose(), [target]);

  const uniforms = useMemo(() => ({
    uTex: { value: target.texture },
    uCentre: { value: new THREE.Vector2(neb.ra, neb.dec) },
    uExtent: { value: new THREE.Vector2(ex, ey) },
    uIntensity: { value: intensity },
    uLevel: sightLevel(neb.name),
  }), [target, neb, intensity, ex, ey]);

  // A world quad covering the baked box: the projection stretches RA by
  // 1/cos(dec), most at the box's pole-ward edge
  const { x, y, w, h } = useMemo(() => {
    const p = projectSky(neb.ra / 15, neb.dec, SCALE);
    const decEdge = Math.min(89, Math.max(Math.abs(neb.dec - ey), Math.abs(neb.dec + ey)));
    const halfW = ex / Math.cos((decEdge * Math.PI) / 180);
    return { x: p.x, y: p.y, w: 2 * halfW * SCALE * 1.02, h: 2 * ey * SCALE * 1.02 };
  }, [neb, ex, ey]);

  return (
    <mesh position={[x, y, NEBULA_Z]} renderOrder={-65}>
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

export default function NebulaField({ intensity = 1 }: { intensity?: number }) {
  return (
    <group>
      {NEBULAE.map((neb, i) => (
        <NebulaPatch key={neb.name} neb={neb} seed={i + 1} intensity={intensity} />
      ))}
    </group>
  );
}

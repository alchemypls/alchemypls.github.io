"use client";

import { useEffect, useLayoutEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { SkyField, GAME_UNITS_PER_DEGREE } from "../../sim/sky";
import { NOISE2, ROT2 } from "../../render/glsl";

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
 * haze); each frame draws that, plus two cheap octaves of live grain so it
 * stays crisp at play zoom. (Shading it live every frame cost a laptop GPU
 * most of its frame budget.)
 */

const SCALE = GAME_UNITS_PER_DEGREE; // world units per degree
/** Baked sheet texture: at most this many texels on its long side (~15 per degree over the field — the clouds are soft). */
const BAKE_MAX = 2048;
/** The bake stores sqrt(rgb × BAKE_GAIN) — precision in the faint wisps. */
const BAKE_GAIN = 4.0;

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
  float plane = exp(-pow(bd / 22.0, 2.0));
  // MBM 53–55 (Pegasus, l ≈ 90°, b ≈ −35°) and the Cepheus flare (l ≈ 110°, b ≈ +15°)
  float mbm = exp(-(pow((ld - 90.0) / 9.0, 2.0) + pow((bd + 35.0) / 7.0, 2.0)));
  float flare = exp(-(pow((ld - 110.0) / 14.0, 2.0) + pow((bd - 15.0) / 8.0, 2.0)));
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

/** Draws a baked sheet: decode, live grain, dither. */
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
uniform float uIntensity;
uniform float uFreq;
varying vec2 vUv;
varying vec2 vSky;
${NOISE2}
void main() {
  vec4 t = texture2D(uTex, vUv);
  vec3 rgb = t.rgb * t.rgb * (4.0 / ${BAKE_GAIN.toFixed(1)});
  // Detail finer than the bake resolves: three octaves of live grain, each
  // faded out where it would be sub-pixel (no shimmer when zoomed out)
  vec2 g = vSky * uFreq * 10.0;
  float px = length(fwidth(g));
  float grain = 0.0, wsum = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) {
    float keep = 1.0 - smoothstep(0.3, 0.6, px);
    grain += a * mix(0.5, noise(g), keep);
    wsum += a;
    g = g * 2.2 + vec2(7.1, 3.7); px *= 2.2; a *= 0.6;
  }
  grain /= wsum;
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

  // Bake before the first frame: the sheet shader on the same plane, seen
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
    const prev = gl.getRenderTarget();
    gl.setRenderTarget(target);
    gl.render(scene, cam);
    gl.setRenderTarget(prev);
    geo.dispose();
    mat.dispose();
  }, [gl, target, w, h, cx, cy, freq, seed]);
  useEffect(() => () => target.dispose(), [target]);

  const uniforms = useMemo(() => ({
    uTex: { value: target.texture },
    uIntensity: { value: bright },
    uFreq: { value: freq },
  }), [target, bright, freq]);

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

/**
 * Star suns (WebGL 1).
 *
 * The grounded look for stars: each is a small turning ball of plasma like an
 * EUV image of the Sun — a dark mottled surface laced with filaments, a rim
 * that glows brighter than the face (the hot corona is thinnest seen face-on),
 * bright active regions with loops arching over them, and a soft halo with
 * fine wisps streaming off the rim. It moves continuously (no
 * stop-motion; that's reserved for the player's playful effects). Activity
 * wakes as the star is tied; the pop flares one region.
 *
 * Renders each star as a quad onto its own canvas. Either that canvas is on
 * the page, stacked between the 2D layers (the live game — nothing to copy),
 * or it's offscreen and the caller draws it into its 2D scene at the right
 * layer (above fireworks, under the moth) — the sandbox.
 * Colours come from the star's spectral class (FLAME_COLORS, SURFACE_COLORS).
 */

import { FLAME_COLORS, FlameState, SURFACE_COLORS, SpectralClass } from "./starFlame";
import { hexToRgb } from "./util";
import { NOISE3 } from "../render/glsl";

const VERT = `
attribute vec2 aPos;
uniform vec2 uCenter;   // css px, y down
uniform float uHalf;    // quad half-size, css px
uniform float uRadius;  // star radius, css px
uniform vec2 uRes;      // css px
varying vec2 vLocal;    // position in star radii, y up
void main() {
  vec2 px = uCenter + aPos * uHalf;
  vLocal = vec2(aPos.x, -aPos.y) * uHalf / uRadius;
  gl_Position = vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0);
}
`;

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vLocal;
uniform float uTime;
uniform float uSeed;
uniform float uPx;       // one css px, in star radii
uniform float uSize;     // ball radius × star radius: 1 … ~1.35 pop peak
uniform float uBright;   // 0.55 quiet … 0.95 active … ~1.6 pop peak
uniform float uActivity; // 0 quiet surface … 1 hot spots everywhere
uniform float uFlare;    // pop flare, 0–1
uniform float uRim;      // extra rim glow: the moth is near / the tie needs it, 0–1
uniform float uMuted;    // another constellation's star while tying: grey, 0–1
uniform float uOpacity;
uniform vec3 uOuter;
uniform vec3 uMid;
uniform vec3 uCore;
uniform vec3 uSurface;

${NOISE3}
float fbm3(vec3 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise3(p); p = p * 2.02 + vec3(3.1, 1.7, 5.3); a *= 0.5; }
  return v;
}

float h1(float x) { return fract(sin(x * 12.9898 + 78.233) * 43758.5453); }

// The ball's spin: about its own axis, leaned in the sky and tipped a little
// toward us so its turning reads as a sphere. Screen ↔ body frame.
float gLean, gTip, gSpin;
vec3 rotX(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z); }
vec3 rotY(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z); }
vec3 rotZ(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(c * v.x - s * v.y, s * v.x + c * v.y, v.z); }
vec3 toBody(vec3 v) { return rotY(rotX(rotZ(v, -gLean), -gTip), gSpin); }
vec3 toScreen(vec3 v) { return rotZ(rotX(rotY(v, -gSpin), gTip), gLean); }

void main() {
  // Ball space: the ball's radius is 1
  vec2 p = vLocal / max(uSize, 0.05);
  float r = length(p);
  float px = uPx / max(uSize, 0.05);
  float disc = 1.0 - smoothstep(1.0 - px * 1.5, 1.0, r);
  float t = uTime;
  vec2 dir = r > 1e-4 ? p / r : vec2(0.0, 1.0);

  // Point on the sphere (n), and on the turning ball itself (q).
  // About one turn per ~45 s at rest, a little faster or slower per star.
  float z = sqrt(max(0.0, 1.0 - min(r * r, 1.0)));
  vec3 n = vec3(p, z);
  gLean = (h1(uSeed) - 0.5) * 0.9;
  gTip = 0.2 + 0.25 * h1(uSeed + 1.0);
  gSpin = t * 0.35 * (0.75 + 0.5 * h1(uSeed + 2.0)) + uSeed;
  vec3 q = toBody(n) + uSeed * 0.37;

  // Surface: fine flowing granulation, laced with thin dark filaments
  vec3 wq = q * 2.2;
  vec3 warp = vec3(fbm3(wq + t * 0.2), fbm3(wq + 5.2 - t * 0.18), fbm3(wq + 9.1 + t * 0.1));
  float mott = fbm3(q * 8.0 + warp * 2.0 + t * 0.08);
  float fil = 1.0 - abs(fbm3(q * 4.0 + warp * 1.4) * 2.0 - 1.0);
  fil = smoothstep(0.82, 0.97, fil);
  float fib = 1.0 - abs(fbm3(q * 14.0 + warp * 2.5 - t * 0.5) * 2.0 - 1.0);

  // Active regions: a few seeded bipoles in two belts either side of the
  // equator, carried round as the ball turns — crossing the face, then their
  // loops rising over the rim as they go round the back. They wake one by one
  // with activity, spread round the ball in waking order so a tie's progress
  // always shows on the side facing us. Each has two bright footpoints, a warm
  // wash, loops arching between the footpoints, and feeds the wisps streaming
  // off the rim beside it.
  float spot = 0.0, wash = 0.0, loops = 0.0, wispBoost = 0.0;
  vec3 best = vec3(0.0, 0.0, -2.0);
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    float s = smoothstep(fi * 0.11 + 0.02, fi * 0.11 + 0.17, uActivity);
    if (s <= 0.0) continue;
    float k = uSeed * 7.13 + fi * 3.71;
    // Each region wanders a little, slowly twists and breathes, flickers, and
    // now and then brightens in a brief burst
    float wob = t * (0.5 + 0.4 * h1(k + 7.0));
    float lon = (mod(fi * 3.0, 8.0) + 0.6 * (h1(k) - 0.5)) * 0.7854;
    float lat = (mod(fi, 2.0) * 2.0 - 1.0) * (0.17 + 0.5 * h1(k + 1.0));
    vec3 cb = vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon));
    vec3 east = vec3(cos(lon), 0.0, -sin(lon)), north = cross(cb, east);
    cb = normalize(cb + (east * sin(wob + k) + north * cos(wob * 0.8 + k * 1.3)) * 0.07);
    float rot = h1(k + 3.0) * 6.283 + t * 0.3 * (h1(k + 8.0) - 0.5);
    vec3 tng = normalize(east * cos(rot) + north * sin(rot));
    float sep = (0.16 + 0.12 * h1(k + 6.0)) * (1.0 + 0.2 * sin(t * 1.1 + k * 2.0));
    vec3 c = toScreen(cb);
    vec3 c1 = toScreen(normalize(cb + tng * sep)), c2 = toScreen(normalize(cb - tng * sep));
    float burst = pow(max(0.0, sin(t * (0.6 + 0.5 * h1(k + 9.0)) + k * 4.0)), 16.0);
    float glow = s * (0.8 + 0.2 * sin(t * 3.1 + k * 5.0) + 1.3 * burst);

    // On the face
    spot += glow * (exp(-(1.0 - dot(n, c1)) * 160.0) + exp(-(1.0 - dot(n, c2)) * 160.0));
    wash += s * (1.0 + burst) * exp(-(1.0 - dot(n, c)) * 18.0);
    vec3 sc = c, s1 = c1, s2 = c2;
    if (s > 0.5 && sc.z > best.z) best = sc;

    // Loops: arcs through both footpoints are lines of constant angle between
    // them; draw a fan of them on the side facing away from the ball's centre
    vec2 a = p - s1.xy, b = p - s2.xy;
    vec2 chord = s2.xy - s1.xy;
    vec2 mid = (s1.xy + s2.xy) * 0.5;
    vec2 nrm = vec2(-chord.y, chord.x);
    vec2 up = length(mid) > 0.05 ? mid : nrm;
    float ph = atan(a.x * b.y - a.y * b.x, dot(a, b)) * sign(dot(nrm, up)) / 3.14159;
    float band = smoothstep(0.25, 0.4, ph) * (1.0 - smoothstep(0.9, 0.98, ph));
    // Wavering, uneven strands — each its own brightness, some barely there —
    // slowly swelling outward from the footpoints, with bright knots of plasma
    // flowing along them
    ph += (fbm3(vec3(p * 7.0, t * 0.4 + fi * 5.0)) - 0.5) * 0.16;
    float lf = ph * 7.0 + t * 0.6 * (0.6 + 0.8 * h1(k + 10.0));
    float strand = h1(floor(lf) + k);
    float flow = 0.45 + 1.1 * noise3(vec3(p * 10.0, t * 1.5 + fi * 3.0));
    float line = pow(1.0 - abs(fract(lf) - 0.5) * 2.0, 5.0) * (0.15 + 1.1 * strand * strand) * flow;
    vec2 dm = p - mid;
    float fall = exp(-dot(dm, dm) / (sep * sep * 2.5));
    // Behind the rim: only the part rising above it shows
    float front = smoothstep(-0.05, 0.05, sc.z);
    float occl = mix(1.0 - disc, 1.0, front);
    loops += s * (1.0 + 0.8 * burst) * smoothstep(-0.35, 0.0, sc.z) * band * line * fall * occl;

    // Near the rim, it feeds the wisps there
    float ld = max(0.0, dot(dir, normalize(sc.xy + vec2(1e-4))));
    wispBoost += s * pow(ld, 40.0) * (1.0 - abs(sc.z));
  }
  // Footpoints: ragged, fibrous patches; faint scattered brightenings elsewhere
  float rag = fbm3(q * 10.0 + warp * 1.5 - t * 0.35);
  float hot = smoothstep(0.15, 1.1, min(spot, 1.5) * (0.4 + 1.2 * rag)) * (0.45 + 0.9 * fib);
  float speck = fbm3(q * 22.0 + warp * 3.0 + t * 0.3);
  hot += smoothstep(0.64, 0.85, speck) * 0.3 * uActivity;

  vec3 col = uSurface * (0.25 + 1.6 * mott * mott);
  col *= 1.0 - 0.6 * fil;
  col += uOuter * 0.1 * mott * (0.3 + 0.7 * uActivity);
  col += uOuter * min(wash, 1.0) * 0.16 * uBright * (0.5 + mott);
  // Rim brighter than the face
  float limb = pow(1.0 - z, 2.0);
  col += uOuter * limb * (0.4 + 0.6 * uActivity + 0.9 * uRim) * uBright * 1.3;
  // Footpoints: outer → mid → core with heat
  vec3 hotc = mix(uOuter, uMid, smoothstep(0.25, 0.7, hot));
  hotc = mix(hotc, uCore, smoothstep(0.7, 1.1, hot));
  col += hotc * hot * uBright * 1.3;
  vec3 loopCol = mix(uMid, uCore, 0.35) * loops * uBright;
  col += loopCol * 0.8;
  // Pop flare: a blue-white burst from the most face-on awake region
  vec3 fp = best.z > -1.5 ? normalize(best) : vec3(0.0, 0.0, 1.0);
  float flare = uFlare * exp(-(1.0 - dot(n, fp)) * 14.0);
  col += mix(uCore, vec3(0.72, 0.8, 1.0), 0.6) * flare * 2.5;

  // Outside: a soft ragged corona, with fine wisps streaming outward
  float out_ = max(r - 1.0, 0.0);
  float ragged = fbm3(vec3(dir * 2.5, out_ * 3.0 - t * 0.5) + uSeed);
  float streak = fbm3(vec3(dir * 16.0, out_ * 1.5 - t * 0.45) + uSeed);
  streak = streak * streak * 3.0;
  float corona = exp(-out_ * 5.0) * (0.2 + 0.3 * uActivity + 0.45 * uRim) * uBright * (0.55 + 0.9 * ragged);
  float wisp = exp(-out_ * 5.0) * streak * (0.03 + 0.08 * uActivity + 0.45 * min(wispBoost, 1.0)) * uBright;
  float halo = (corona + wisp) * (1.0 + 1.5 * uFlare);
  vec3 haloCol = mix(uOuter, uMid, 0.3) * halo + loopCol;

  // Premultiplied: the ball is solid, the halo and loops glow over what's behind
  vec3 rgb = col * disc + haloCol * (1.0 - disc);
  float alpha = disc + clamp(halo + loops * 0.6, 0.0, 1.0) * 0.5 * (1.0 - disc);
  // Another constellation's star: grey and dim, so it can't pass for a target
  float g = dot(rgb, vec3(0.3, 0.59, 0.11));
  rgb = mix(rgb, vec3(g) * 0.6, uMuted);
  alpha *= 1.0 - 0.3 * uMuted;
  gl_FragColor = vec4(rgb, alpha) * clamp(uOpacity, 0.0, 1.0);
}
`;

export interface FlameDraw {
  /** Star centre and radius, CSS px. */
  x: number;
  y: number;
  radius: number;
  cls: SpectralClass;
  state: FlameState;
  /** Per-star variation. */
  seed: number;
  time: number;
  /** Extra rim glow, 0–1: the moth is near, or the tie still needs this star. */
  rim?: number;
  /** 0–1: another constellation's star while tying — greyed so it can't pass for a target. */
  muted?: number;
}

export interface FlameLayer {
  /** The canvas holding this frame's flames. */
  canvas: HTMLCanvasElement;
  /** It's on the page already; otherwise draw `canvas` into the scene. */
  direct: boolean;
  /** Clear for a new frame at this size. */
  begin(width: number, height: number, dpr: number): void;
  draw(f: FlameDraw): void;
  dispose(): void;
}

/** "#rrggbb" → GL floats, 0–1. */
const hexRgb = (hex: string) => hexToRgb(hex).map((c) => c / 255) as [number, number, number];

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(`flame shader: ${gl.getShaderInfoLog(sh)}`);
  return sh;
}

/** Colours per spectral class, as GL floats (outer, mid, core, surface). */
const CLASS_RGB = new Map<SpectralClass, [number, number, number][]>();
function classRgb(cls: SpectralClass) {
  let c = CLASS_RGB.get(cls);
  if (!c) CLASS_RGB.set(cls, (c = [...FLAME_COLORS[cls].map(hexRgb), hexRgb(SURFACE_COLORS[cls])]));
  return c;
}

/**
 * Returns null without WebGL (caller falls back to the 2D flame).
 * `target`: draw straight onto this on-page canvas; without it, an offscreen
 * one the caller copies from (which needs preserveDrawingBuffer).
 */
export function createFlameLayer(target?: HTMLCanvasElement | null): FlameLayer | null {
  const direct = !!target;
  const canvas = target ?? document.createElement("canvas");
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: !direct, antialias: false });
  if (!gl) return null;

  let prog: WebGLProgram;
  try {
    prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "link failed");
  } catch (e) {
    console.warn(e);
    return null;
  }
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); // premultiplied

  const U = (n: string) => gl.getUniformLocation(prog, n);
  const L = {
    center: U("uCenter"), half: U("uHalf"), radius: U("uRadius"), res: U("uRes"),
    time: U("uTime"), seed: U("uSeed"), px: U("uPx"), size: U("uSize"), bright: U("uBright"),
    activity: U("uActivity"), flare: U("uFlare"), rim: U("uRim"), muted: U("uMuted"), opacity: U("uOpacity"),
    outer: U("uOuter"), mid: U("uMid"), core: U("uCore"), surface: U("uSurface"),
  };

  return {
    canvas,
    direct,
    begin(width, height, dpr) {
      const w = Math.round(width * dpr), h = Math.round(height * dpr);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(L.res, width, height);
    },
    draw(f) {
      const [o, m, c, sf] = classRgb(f.cls);
      // Quad big enough for the ball and its halo at this size
      const half = f.radius * 2.3 * f.state.size;
      gl.uniform2f(L.center, f.x, f.y);
      gl.uniform1f(L.half, half);
      gl.uniform1f(L.radius, f.radius);
      gl.uniform1f(L.time, f.time);
      gl.uniform1f(L.seed, f.seed);
      gl.uniform1f(L.px, 1 / Math.max(1, f.radius));
      gl.uniform1f(L.size, f.state.size);
      gl.uniform1f(L.bright, f.state.bright);
      gl.uniform1f(L.activity, f.state.activity);
      gl.uniform1f(L.flare, f.state.flare);
      gl.uniform1f(L.rim, f.rim ?? 0);
      gl.uniform1f(L.muted, f.muted ?? 0);
      gl.uniform1f(L.opacity, f.state.opacity);
      gl.uniform3f(L.outer, o[0], o[1], o[2]);
      gl.uniform3f(L.mid, m[0], m[1], m[2]);
      gl.uniform3f(L.core, c[0], c[1], c[2]);
      gl.uniform3f(L.surface, sf[0], sf[1], sf[2]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    dispose() {
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
    },
  };
}

/**
 * Speed warp for the background art (WebGL 1).
 *
 * Draws a source image (washi + finished art) through a displacement field:
 * - The moth bends space like a mass moving through a sheet: art around it is
 *   pinched in toward it and dragged along with it, with a faint colour split
 *   near top speed — all scaled by the 0.01–1 speed factor.
 * - Trail: a crease dragged through the art along the recent path — pulled in
 *   toward the line and stretched along it — running the length of the tail
 *   and narrowing toward its tip. Nothing is drawn; only the bend shows it.
 * - Vacuum shadow: a soft dark halo when slow, so the moth still reads on busy
 *   art without any speed to warp with.
 *
 * Only the background goes through this; stars / silk / moth draw crisp on top.
 * The shader is written to port directly to a Three.js post-processing pass.
 */

export const MAX_WAKE = 64;

export interface WarpUniforms {
  /** Canvas size in CSS px and device pixel ratio. */
  width: number;
  height: number;
  dpr: number;
  /** Moth position (CSS px) and unit direction of travel (screen space, y down). */
  mothX: number;
  mothY: number;
  dirX: number;
  dirY: number;
  /** Speed factor 0.01–1. */
  speed: number;
  /** Overall effect strength multiplier. */
  strength: number;
  /** Seconds, for ripple motion. */
  time: number;
  /** Wake path packed as [x, y, strength, bend half-width] in CSS px, oldest first. */
  wake: Float32Array;
  wakeCount: number;
}

export interface WarpLayer {
  /** Upload a new background image (call when it changes, not every frame). */
  setSource(src: HTMLCanvasElement): void;
  resize(width: number, height: number, dpr: number): void;
  render(u: WarpUniforms): void;
  /** Blank the canvas (nothing to show). */
  clear(): void;
  dispose(): void;
}

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;
uniform sampler2D uTex;
uniform vec2 uRes;      // css px
uniform float uDpr;
uniform vec2 uMoth;     // css px, y down
uniform vec2 uDir;      // unit, y down
uniform float uSpeed;   // 0.01..1
uniform float uStrength;
uniform float uTime;
uniform vec4 uWake[${MAX_WAKE}];
uniform int uWakeCount;
uniform float uOpaque;  // 1 = opaque art (washi), 0 = transparent art over the scene

vec4 sampleAt(vec2 p) {
  return texture2D(uTex, clamp(p / uRes, vec2(0.0), vec2(1.0)));
}

void main() {
  // Pixel position in CSS px, origin top-left (matches the 2D canvases)
  vec2 p = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
  vec2 disp = vec2(0.0);
  float s = uSpeed * uStrength;

  // ── Moth: a mass moving through the sheet ─────────────────────────────────
  vec2 d = p - uMoth;
  float r = length(d);
  float R = mix(14.0, 42.0, uSpeed);
  float fall = exp(-(r * r) / (R * R));
  // Pinch: sample from further out, so the art is drawn in toward the moth
  disp += d * (0.45 * s * fall);
  // Drag: sample from behind, so the art near it is pulled along with it
  disp -= uDir * (10.0 * s * fall);

  // ── Trail: a crease dragged through the art ───────────────────────────────
  // Nearest point on the wake path (oldest → newest, so segments point along
  // travel); strength fades with age, band width grows with speed
  float wd = 1e9;
  vec2 wn = vec2(0.0);
  vec2 wt = vec2(0.0);
  float wStr = 0.0;
  float wW = 1.0;
  for (int i = 1; i < ${MAX_WAKE}; i++) {
    if (i >= uWakeCount) break;
    vec4 a = uWake[i - 1];
    vec4 b = uWake[i];
    vec2 ab = b.xy - a.xy;
    float len2 = dot(ab, ab);
    if (len2 < 1e-4) continue;
    float t = clamp(dot(p - a.xy, ab) / len2, 0.0, 1.0);
    vec2 c = a.xy + ab * t;
    float dd = length(p - c);
    if (dd < wd) {
      wd = dd;
      wn = (p - c) / max(dd, 1e-3);
      wt = ab / sqrt(len2);
      wStr = mix(a.z, b.z, t);
      wW = mix(a.w, b.w, t);
    }
  }
  float prof = exp(-(wd * wd) / (wW * wW));
  float k = wStr * uStrength;
  // Pinch toward the line: the art folds into a crease along the path
  disp += wn * (wd * 0.55 * prof * k);
  // Drag along the path: the art is stretched forward, the way the moth went
  disp -= wt * (wW * 0.9 * prof * k);

  vec2 sp = p + disp;
  vec4 col = sampleAt(sp);

  // Faint colour split near top speed, along the direction of travel
  float split = smoothstep(0.65, 1.0, uSpeed) * uStrength * exp(-(r * r) / (R * R * 2.5)) * 2.5;
  if (split > 0.01) {
    col.r = sampleAt(sp + uDir * split).r;
    col.b = sampleAt(sp - uDir * split).b;
  }


  // Vacuum shadow: soft dark halo, strongest when slow
  float halo = (1.0 - uSpeed) * 0.38 * exp(-(r * r) / (22.0 * 22.0));
  col.rgb *= 1.0 - halo;

  gl_FragColor = vec4(col.rgb, mix(col.a, 1.0, uOpaque));
}
`;

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error(`warp shader: ${gl.getShaderInfoLog(sh)}`);
  }
  return sh;
}

/**
 * Returns null when WebGL isn't available (caller falls back to no warp).
 * `transparent`: the art has no background of its own (e.g. fireworks over the
 * game's starfield) — keep its alpha so the scene shows through.
 */
export function createWarpLayer(canvas: HTMLCanvasElement, { transparent = false } = {}): WarpLayer | null {
  const gl = canvas.getContext("webgl", { alpha: transparent, antialias: false, premultipliedAlpha: false });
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

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  // Any canvas size (non-power-of-two): clamp + linear, no mipmaps
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  const loc = (n: string) => gl.getUniformLocation(prog, n);
  const L = {
    tex: loc("uTex"), res: loc("uRes"), dpr: loc("uDpr"), moth: loc("uMoth"), dir: loc("uDir"),
    speed: loc("uSpeed"), strength: loc("uStrength"), time: loc("uTime"),
    wake: loc("uWake"), wakeCount: loc("uWakeCount"),
  };
  gl.uniform1i(L.tex, 0);
  gl.uniform1f(loc("uOpaque"), transparent ? 0 : 1);

  return {
    setSource(src) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      // Row 0 of the canvas → v = 0, so sampling with top-left CSS coords lines up
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    },
    resize(width, height, dpr) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    render(u) {
      gl.uniform2f(L.res, u.width, u.height);
      gl.uniform1f(L.dpr, u.dpr);
      gl.uniform2f(L.moth, u.mothX, u.mothY);
      gl.uniform2f(L.dir, u.dirX, u.dirY);
      gl.uniform1f(L.speed, u.speed);
      gl.uniform1f(L.strength, u.strength);
      gl.uniform1f(L.time, u.time);
      gl.uniform4fv(L.wake, u.wake);
      gl.uniform1i(L.wakeCount, u.wakeCount);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    clear() {
      gl.clearColor(0, 0, 0, transparent ? 0 : 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
    dispose() {
      gl.deleteTexture(tex);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
    },
  };
}

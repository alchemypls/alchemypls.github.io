/**
 * Small shared helpers for the fx renderers: seeded randomness, colour
 * strings, smoothing curves, and cached glow sprites.
 */

// ─── Seeded randomness ────────────────────────────────────────────────────────

export function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable pseudo-random in [0, 1) from (seed, a, b) — same inputs, same value. */
export function hash01(seed: number, a: number, b = 0): number {
  return mulberry32((seed ^ Math.imul(a + 1, 73856093) ^ Math.imul(b + 1, 19349663)) >>> 0)();
}

// ─── Colour ───────────────────────────────────────────────────────────────────

export type RGB = [number, number, number];

/** `rgba()` string for an RGB triple scaled by brightness `k` (clamped). */
export function rgbaK(c: RGB, k = 1, a = 1): string {
  return `rgba(${Math.min(255, c[0] * k) | 0},${Math.min(255, c[1] * k) | 0},${Math.min(255, c[2] * k) | 0},${a})`;
}

/** "#rrggbb" → [r, g, b], 0–255. */
export function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** `rgba()` string for a "#rrggbb" colour at alpha `a` (clamped 0–1). */
export function hexAlpha(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}

// ─── Curves ───────────────────────────────────────────────────────────────────

/** Closed Catmull-Rom through the points, sampled `per` times per span. */
export function catmullRomClosed(pts: [number, number][], per = 4): [number, number][] {
  const out: [number, number][] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  return out;
}

// ─── Glow sprites ─────────────────────────────────────────────────────────────

const glowCache = new Map<string, HTMLCanvasElement>();

/**
 * A soft radial glow (white-hot centre fading to transparent) in the given
 * colour, pre-rendered once and reused — drawing it with drawImage +
 * globalAlpha is far cheaper than a new radial gradient per particle per frame.
 */
export function glowSprite(r: number, g: number, b: number): HTMLCanvasElement {
  const key = `${r},${g},${b}`;
  let c = glowCache.get(key);
  if (!c) {
    const S = 64;
    c = document.createElement("canvas");
    c.width = c.height = S;
    const x = c.getContext("2d")!;
    const grd = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    grd.addColorStop(0, `rgba(${r},${g},${b},1)`);
    grd.addColorStop(0.35, `rgba(${r},${g},${b},0.45)`);
    grd.addColorStop(1, `rgba(${r},${g},${b},0)`);
    x.fillStyle = grd;
    x.fillRect(0, 0, S, S);
    glowCache.set(key, c);
  }
  return c;
}

/** Draw a cached glow centred at (x, y) with radius `rad` and opacity `a`. */
export function drawGlow(ctx: CanvasRenderingContext2D, sprite: HTMLCanvasElement, x: number, y: number, rad: number, a: number) {
  if (a <= 0.003 || rad <= 0.2) return;
  ctx.globalAlpha = Math.min(1, a);
  ctx.drawImage(sprite, x - rad, y - rad, rad * 2, rad * 2);
  ctx.globalAlpha = 1;
}

/** Remove items failing `keep` in place (no new array) — for per-step particle lists. */
export function compactInPlace<T>(list: T[], keep: (item: T) => boolean) {
  let w = 0;
  for (let i = 0; i < list.length; i++) if (keep(list[i])) list[w++] = list[i];
  list.length = w;
}

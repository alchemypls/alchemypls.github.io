/**
 * Glitter along the moth's wake — world-space sparkle particles.
 *
 * Colour: luminous violet / lavender, matching the luna moth's purple edges.
 *
 * Shed from the moth at a rate that scales with its speed factor (0.01–1),
 * they start tight on the path and slowly drift outward, twinkling, and fade
 * over about the wake's length — so the glitter shows the tail while the
 * warp bends space underneath. Mostly tiny dots; now and then a 4-point glint.
 */

export interface Glint {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  /** Screen px radius at full brightness. */
  size: number;
  /** Twinkle rate (Hz) and phase. */
  tw: number;
  ph: number;
  star: boolean;
  /** Has a soft halo. */
  glow: boolean;
  /** Brightness at spawn (dimmer when the thruster energy was low). */
  bright: number;
}

export interface GlitterSystem {
  list: Glint[];
  debt: number;
  /** Time until the next sputter cough while the energy is empty. */
  sputterT: number;
}

import { compactInPlace, drawGlow, glowSprite } from "./util";

export function createGlitter(): GlitterSystem {
  return { list: [], debt: 0, sputterT: 0 };
}

/**
 * The trail doubles as the thruster's fuel gauge: `frac` = energy left (0–1),
 * `dry` = empty / locked out. Full → the normal stream; draining → sparser,
 * smaller, dimmer; under 20% → it stutters; empty → it sputters (little
 * coughs of a few dim sparks at irregular intervals).
 */
export interface GlitterEnergy {
  frac: number;
  dry: boolean;
}

const MAX = 900;

/** Gaussian-ish random in about [-1, 1]. */
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

export function stepGlitter(
  g: GlitterSystem, dt: number,
  src: { x: number; y: number; vx: number; vy: number; speed01: number },
  density: number, lifeSeconds: number,
  energy: GlitterEnergy = { frac: 1, dry: false },
) {
  const s = src.speed01;
  const e = Math.max(0, Math.min(1, energy.frac));
  // Barely any when cruising, a dense stream at full thruster speed —
  // thinned out as the energy runs down
  const fuel = 0.15 + 0.85 * Math.pow(e, 0.8);
  const sizeMul = 0.5 + 0.5 * e;
  const bright = 0.45 + 0.55 * e;
  let burst = 0;
  if (energy.dry) {
    // Sputter: no steady stream, just occasional coughs of a few dim sparks
    g.debt = 0;
    g.sputterT -= dt;
    if (g.sputterT <= 0 && s > 0.03) {
      burst = 2 + Math.floor(Math.random() * 5);
      g.sputterT = 0.15 + Math.random() * 0.5;
    }
  } else {
    // Under 20% it stutters: the stream keeps catching and dropping out
    const stutter = e < 0.2 && Math.random() < 0.45 * (1 - e / 0.2) ? 0.08 : 1;
    g.debt += density * 360 * Math.pow(s, 1.6) * fuel * stutter * dt;
  }
  const sp = Math.hypot(src.vx, src.vy);
  const dx = sp > 1e-6 ? src.vx / sp : 0, dy = sp > 1e-6 ? src.vy / sp : 0;
  const nx = -dy, ny = dx;
  while (g.debt >= 1 || burst > 0) {
    const sputter = burst > 0;
    if (sputter) burst--; else g.debt -= 1;
    const off = gauss() * (0.08 + 0.12 * s);  // tight on the line
    const drift = gauss() * (0.25 + 0.9 * s); // spreads out over time
    const back = 0.4 + Math.random() * 0.6;
    // Spawn spread back along the step so a fast moth leaves a continuous line
    const along = Math.random() * sp * dt;
    g.list.push({
      x: src.x - dx * along + nx * off,
      y: src.y - dy * along + ny * off,
      vx: nx * drift - dx * back * 0.3,
      vy: ny * drift - dy * back * 0.3,
      age: 0,
      life: sputter ? 0.25 + Math.random() * 0.35 : lifeSeconds * (0.55 + Math.random() * 0.6),
      size: (0.6 + Math.random() * Math.random() * 2.2) * (sputter ? 0.5 : sizeMul),
      tw: 2 + Math.random() * 6,
      ph: Math.random() * Math.PI * 2,
      star: !sputter && Math.random() < 0.035 * e,
      glow: !sputter && Math.random() < 0.35 * (0.3 + 0.7 * e),
      bright: sputter ? 0.4 : bright,
    });
  }
  for (const p of g.list) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const drag = Math.pow(0.55, dt);
    p.vx *= drag; p.vy *= drag;
  }
  compactInPlace(g.list, (p) => p.age < p.life);
  if (g.list.length > MAX) g.list.splice(0, g.list.length - MAX);
}

export function drawGlitter(
  ctx: CanvasRenderingContext2D, g: GlitterSystem,
  X: (x: number) => number, Y: (y: number) => number, time: number,
) {
  if (g.list.length === 0) return;
  // Cached glow sprites instead of a new gradient per sparkle per frame
  const halo = glowSprite(150, 100, 240), core = glowSprite(240, 228, 255);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const p of g.list) {
    const t = p.age / p.life;
    const fade = t < 0.1 ? t / 0.1 : 1 - (t - 0.1) / 0.9;
    const twinkle = 0.45 + 0.55 * Math.max(0, Math.sin(time * p.tw * Math.PI * 2 + p.ph));
    const a = fade * twinkle * p.bright;
    if (a < 0.03) continue;
    const x = X(p.x), y = Y(p.y);
    // Luminous violet → lavender (echoes the moth's purple edges; additive, so it glows)
    const v = (p.ph * 7) % 40 | 0;
    const col = `rgba(${170 + v},${120 + v},255,${(0.95 * a).toFixed(3)})`;
    ctx.fillStyle = col;
    if (p.star) {
      // Glint: soft core + a thin 4-point cross
      const r = p.size * 4 * a;
      drawGlow(ctx, core, x, y, r, 0.9 * a);
      ctx.strokeStyle = `rgba(236,224,255,${(0.8 * a).toFixed(3)})`;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(x - r * 1.8, y); ctx.lineTo(x + r * 1.8, y);
      ctx.moveTo(x, y - r * 1.8); ctx.lineTo(x, y + r * 1.8);
      ctx.stroke();
    } else {
      const r = Math.max(0.5, p.size * (0.7 + 0.3 * twinkle));
      if (p.glow) drawGlow(ctx, halo, x, y, r * 4, 0.35 * a);
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Embers and smoke shed by the fire butterfly — world-space particles.
 *
 * Embers burn out like real sparks: white-hot with a little halo and a motion
 * streak → yellow → orange, flickering and crackling → deep red, shrinking,
 * sometimes a last flare → grey ash that drifts and fades. Smoke: faint grey
 * wisps that swell and fade more slowly. Now and then a music note
 * (owner, 2026-12-08): it pops out of her, rises, sways and fades.
 */

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  kind: "ember" | "smoke" | "note";
  /** Per-particle randomness (flicker phase, whether it flares before dying). */
  seed: number;
}

export interface EmberSystem {
  list: Particle[];
  /** Fractional particles carried between steps so low rates still spawn. */
  emberDebt: number;
  smokeDebt: number;
  /** Seconds until the next note. */
  noteIn: number;
}

import { compactInPlace, drawGlow, glowSprite } from "./util";
import { noteGlyph, pop } from "./noteGlyph";

/** A note every this many seconds (at random between), lasting NOTE_LIFE. */
const NOTE_EVERY: [number, number] = [3, 7], NOTE_LIFE = 1.8;
const nextNote = () => NOTE_EVERY[0] + Math.random() * (NOTE_EVERY[1] - NOTE_EVERY[0]);

export function createEmbers(): EmberSystem {
  return { list: [], emberDebt: 0, smokeDebt: 0, noteIn: nextNote() };
}

const MAX = 400;

/**
 * Spawn around (x, y) — `radius` world units — drifting with a fraction of the
 * source's velocity, then age everything. Rates are per second.
 */
export function stepEmbers(
  e: EmberSystem, dt: number,
  src: { x: number; y: number; vx: number; vy: number; radius: number },
  emberRate: number, smokeRate: number, notes = true,
) {
  e.emberDebt += emberRate * dt;
  e.smokeDebt += smokeRate * dt;
  const spawn = (kind: Particle["kind"]) => {
    const a = Math.random() * Math.PI * 2, r = Math.random() * src.radius;
    const drift = kind === "ember" ? 1.2 : 0.4;
    e.list.push({
      x: src.x + Math.cos(a) * r, y: src.y + Math.sin(a) * r,
      vx: src.vx * 0.15 + (Math.random() - 0.5) * drift,
      vy: src.vy * 0.15 + (Math.random() - 0.5) * drift,
      age: 0,
      life: kind === "ember" ? 0.9 + Math.random() * 1.1 : 1.4 + Math.random() * 1.2,
      size: kind === "ember" ? 0.05 + Math.random() * 0.07 : 0.25 + Math.random() * 0.25,
      kind,
      seed: Math.random(),
    });
  };
  while (e.emberDebt >= 1) { spawn("ember"); e.emberDebt -= 1; }
  while (e.smokeDebt >= 1) { spawn("smoke"); e.smokeDebt -= 1; }
  e.noteIn -= dt;
  if (e.noteIn <= 0) {
    e.noteIn = nextNote();
    if (notes) e.list.push({
      x: src.x, y: src.y,
      // Up and a little to one side (world y is up), a touch of her drift
      vx: src.vx * 0.1 + (Math.random() - 0.5) * 0.8, vy: src.vy * 0.1 + 0.9 + Math.random() * 0.4,
      age: 0, life: NOTE_LIFE, size: 0, kind: "note", seed: Math.random(),
    });
  }

  for (const p of e.list) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const drag = Math.pow(p.kind === "ember" ? 0.4 : p.kind === "note" ? 0.7 : 0.6, dt);
    p.vx *= drag; p.vy *= drag;
  }
  compactInPlace(e.list, (p) => p.age < p.life);
  if (e.list.length > MAX) e.list.splice(0, e.list.length - MAX);
}

/**
 * Ember colour by burn time t (0 → 1): white-hot → yellow → orange → deep red
 * → grey ash. Returns [r, g, b, heat] where heat (1 → 0) drives glow / blending.
 */
function emberColor(t: number): [number, number, number, number] {
  const stops: [number, [number, number, number]][] = [
    [0, [255, 248, 220]], [0.15, [255, 220, 120]], [0.35, [255, 150, 50]],
    [0.6, [210, 60, 20]], [0.78, [110, 30, 18]], [1, [70, 62, 58]],
  ];
  let i = 0;
  while (i < stops.length - 2 && t > stops[i + 1][0]) i++;
  const [t0, c0] = stops[i], [t1, c1] = stops[i + 1];
  const k = Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));
  const c = c0.map((v, j) => Math.round(v + (c1[j] - v) * k)) as [number, number, number];
  const heat = Math.max(0, 1 - t / 0.75);
  return [c[0], c[1], c[2], heat];
}

export function drawEmbers(
  ctx: CanvasRenderingContext2D, e: EmberSystem,
  X: (x: number) => number, Y: (y: number) => number, R: (r: number) => number,
) {
  ctx.save();
  // Smoke first (under), then embers additively on top. Glows are cached
  // sprites (a few colour buckets) rather than a gradient per particle.
  const smoke = glowSprite(200, 196, 190);
  for (const p of e.list) {
    if (p.kind !== "smoke") continue;
    const t = p.age / p.life;
    drawGlow(ctx, smoke, X(p.x), Y(p.y), R(p.size * (1 + t * 2)), 0.2 * (1 - t));
  }
  for (const p of e.list) {
    if (p.kind !== "ember") continue;
    const t = p.age / p.life;
    const x = X(p.x), y = Y(p.y);
    const [r, g, b, heat] = emberColor(t);
    // Crackle: fast flicker while burning; some flare once just before dying
    let k = 0.75 + 0.25 * Math.sin(p.age * 34 + p.seed * 40) * Math.sin(p.age * 21 + p.seed * 13);
    if (p.seed < 0.3 && t > 0.55 && t < 0.62) k *= 1.8;
    const fade = t > 0.85 ? 1 - (t - 0.85) / 0.15 : 1;
    const rad = Math.max(0.6, R(p.size) * (1 - 0.6 * t));

    if (heat > 0.05) {
      ctx.globalCompositeOperation = "lighter";
      // Halo while hot
      // Colour bucketed (to the nearest 32) so only a handful of sprites exist
      const q = (v: number) => Math.min(255, Math.round(v / 32) * 32);
      drawGlow(ctx, glowSprite(q(r), q(g), q(b)), x, y, rad * (2 + 3 * heat), 0.35 * heat * k);
      // Motion streak while white-hot
      const sp = Math.hypot(p.vx, p.vy);
      if (heat > 0.6 && sp > 0.2) {
        const len = R(sp * 0.05) * heat;
        ctx.strokeStyle = `rgba(255,236,190,${(0.6 * heat * k).toFixed(3)})`;
        ctx.lineWidth = rad;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - (p.vx / sp) * len, y + (p.vy / sp) * len); ctx.stroke();
      }
    } else {
      ctx.globalCompositeOperation = "source-over"; // ash is dark, not light
    }
    ctx.fillStyle = `rgba(${r},${g},${b},${(Math.min(1, 0.95 * k) * fade).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
  }
  // Notes, on top: warm, light, a soft glow behind
  ctx.globalCompositeOperation = "lighter";
  const warm = glowSprite(255, 192, 96);
  for (const p of e.list) {
    if (p.kind !== "note") continue;
    const t = p.age / p.life;
    const a = 0.75 * Math.min(1, t * 8) * (1 - t * t);
    if (a < 0.01) continue;
    const sway = Math.sin(p.age * 3 + p.seed * 6) * 3;
    const x = X(p.x) + sway, y = Y(p.y), size = 12 * (0.4 + 0.6 * pop(Math.min(1, t * 4)));
    drawGlow(ctx, warm, x + 2, y - size * 0.4, size * 1.2, 0.3 * a);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((p.seed - 0.5) * 0.5 + sway * 0.03);
    ctx.fillStyle = ctx.strokeStyle = `rgba(255,214,150,${a.toFixed(3)})`;
    noteGlyph(ctx, p.seed < 0.35 ? 1 : 0, size);
    ctx.restore();
  }
  ctx.restore();
}

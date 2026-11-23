#!/usr/bin/env node
/**
 * Regenerates public/data/constellation_zones.json.
 *
 * Each zone is a convex hull of the constellation's playable nodes,
 * expanded outward by PADDING to allow slight overlap at borders.
 *
 * Coordinate system: pre-scale (stored value × SCALE=2 = world units).
 * Matches ConstellationZones.tsx and autumn_stars.tsx exactly:
 *   x_pre = -(raAdj * 15)    where raAdj = ra > 12 ? ra - 24 : ra
 *   y_pre = dec
 */

import { readFileSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../..');

const nodes = JSON.parse(
  readFileSync(resolve(ROOT, 'public/data/autumn_nodes.json'), 'utf8')
);

// ── Projection (same as autumn_stars.tsx) ────────────────────────────────────
function project(node) {
  let raAdj = node.ra;
  if (raAdj > 12) raAdj -= 24;
  return [-(raAdj * 15), node.dec];
}

// ── Convex hull (Andrew's monotone chain) ────────────────────────────────────
function cross(O, A, B) {
  return (A[0] - O[0]) * (B[1] - O[1]) - (A[1] - O[1]) * (B[0] - O[0]);
}

function convexHull(pts) {
  if (pts.length <= 2) return [...pts];
  const sorted = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  const lower = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0)
      lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0)
      upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

// Expand each hull vertex outward from the centroid by `padding` units
function expandHull(hull, padding) {
  const cx = hull.reduce((s, p) => s + p[0], 0) / hull.length;
  const cy = hull.reduce((s, p) => s + p[1], 0) / hull.length;
  return hull.map(p => {
    const dx = p[0] - cx;
    const dy = p[1] - cy;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 1e-6) return [p[0] + padding, p[1]];
    return [p[0] + (dx / d) * padding, p[1] + (dy / d) * padding];
  });
}

function r4(v) { return Math.round(v * 10000) / 10000; }

// ── Group nodes by constellation ──────────────────────────────────────────────
const byConst = {};
for (const node of nodes) {
  const id = node.constellationId;
  if (!id) continue;
  if (!byConst[id]) byConst[id] = [];
  byConst[id].push(project(node));
}

// ── Build zones ───────────────────────────────────────────────────────────────
// PADDING: pre-scale units (× 2 = world units).
// 4.0 gives ~8 world-unit buffer — allows adjacent zones to overlap slightly.
const PADDING = 4.0;

const ORDER = ['And', 'Peg', 'Psc', 'Cet', 'Ari', 'Tri', 'Cas', 'Per', 'Aqr', 'Scl', 'Phe', 'PsA', 'Gru'];

const zones = ORDER.map(id => {
  const points = byConst[id];
  if (!points) { console.warn(`No nodes found for ${id}`); return null; }

  const hull = convexHull(points);
  const expanded = expandHull(hull, PADDING);

  // Close polygon: last vertex == first
  const polygon = [...expanded, expanded[0]].map(p => [r4(p[0]), r4(p[1])]);

  // Centroid from raw node positions (not hull vertices)
  const cx = r4(points.reduce((s, p) => s + p[0], 0) / points.length);
  const cy = r4(points.reduce((s, p) => s + p[1], 0) / points.length);

  return { id, centroid: [cx, cy], polygon };
}).filter(Boolean);

// ── Write ─────────────────────────────────────────────────────────────────────
writeFileSync(
  resolve(ROOT, 'public/data/constellation_zones.json'),
  JSON.stringify(zones, null, 2)
);

// ── Report ────────────────────────────────────────────────────────────────────
console.log('Zones written for:', zones.map(z => z.id).join(', '));
const allX = zones.flatMap(z => z.polygon.map(p => p[0]));
const allY = zones.flatMap(z => z.polygon.map(p => p[1]));
const xMin = Math.min(...allX), xMax = Math.max(...allX);
const yMin = Math.min(...allY), yMax = Math.max(...allY);
console.log(`Arena pre-scale:  X ${xMin.toFixed(1)} → ${xMax.toFixed(1)},  Y ${yMin.toFixed(1)} → ${yMax.toFixed(1)}`);
console.log(`Arena world-units: X ${(xMin*2).toFixed(1)} → ${(xMax*2).toFixed(1)},  Y ${(yMin*2).toFixed(1)} → ${(yMax*2).toFixed(1)}`);
console.log(`Width: ${((xMax - xMin)*2).toFixed(0)} wu,  Height: ${((yMax - yMin)*2).toFixed(0)} wu`);
console.log('\nPer-constellation hull sizes (world units):');
zones.forEach(z => {
  const xs = z.polygon.map(p => p[0]);
  const ys = z.polygon.map(p => p[1]);
  const w = ((Math.max(...xs) - Math.min(...xs)) * 2).toFixed(0);
  const h = ((Math.max(...ys) - Math.min(...ys)) * 2).toFixed(0);
  console.log(`  ${z.id.padEnd(4)} ${byConst[z.id].length} nodes  ${w}×${h} wu`);
});

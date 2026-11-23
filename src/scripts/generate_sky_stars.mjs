#!/usr/bin/env node
/**
 * Regenerates public/data/sky_stars.json — the real background sky.
 *
 * Every catalogue star (HYG, via src/data/game_universe.json) down to MAG_LIMIT within
 * the play field (the node stars plus a margin), minus the playable node stars (those are
 * drawn as suns by the game).
 *
 * Output: { magLimit, stars: [x, y, mag, cls, x, y, mag, cls, …] } flat, with
 *   x = -(raAdj * 15), y = dec   (degrees, pre-scale — × SCALE=2 for world units,
 *                                 the same projection as autumn_stars.tsx)
 *   cls = spectral class index: 0 O, 1 B, 2 A, 3 F, 4 G, 5 K, 6 M (G if unknown)
 */

import { readFileSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../..');

const MAG_LIMIT = 12.0; // the catalogue thins out past ~9, so this is effectively "all of it"
const MARGIN = 6.5; // degrees beyond the node stars: the play field pad + background margin (FIELD_PAD_DEG + FIELD_BG_MARGIN_DEG in sim/sky.ts), plus a little

const universe = JSON.parse(readFileSync(resolve(ROOT, 'src/data/game_universe.json'), 'utf8'));
const nodes = JSON.parse(readFileSync(resolve(ROOT, 'public/data/autumn_nodes.json'), 'utf8'));

const nodeIds = new Set(nodes.map((n) => String(n.id)));
const xs = nodes.map((n) => -((n.ra > 12 ? n.ra - 24 : n.ra) * 15));
const ys = nodes.map((n) => n.dec);
const box = {
  x0: Math.min(...xs) - MARGIN, x1: Math.max(...xs) + MARGIN,
  y0: Math.min(...ys) - MARGIN, y1: Math.max(...ys) + MARGIN,
};

const CLASSES = 'OBAFGKM';
const r2 = (v) => Math.round(v * 100) / 100;

const out = [];
let n = 0;
for (const s of universe) {
  if (s.mag == null || s.mag > MAG_LIMIT || s.proper === 'Sol' || nodeIds.has(String(s.id))) continue;
  let ra = s.ra;
  if (ra > 12) ra -= 24;
  const x = -(ra * 15), y = s.dec;
  if (x < box.x0 || x > box.x1 || y < box.y0 || y > box.y1) continue;
  const c = CLASSES.indexOf((s.spect ?? '').trim().charAt(0).toUpperCase());
  out.push(r2(x), r2(y), Math.round(s.mag * 10) / 10, c < 0 ? 4 : c);
  n++;
}

writeFileSync(resolve(ROOT, 'public/data/sky_stars.json'), JSON.stringify({ magLimit: MAG_LIMIT, stars: out }));
console.log(`${n} stars to mag ${MAG_LIMIT} in x ${box.x0.toFixed(0)}…${box.x1.toFixed(0)}, y ${box.y0.toFixed(0)}…${box.y1.toFixed(0)}`);

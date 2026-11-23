#!/usr/bin/env node
/**
 * Regenerates public/data/star_info.json — what the survey knows about each
 * playable star, for C.O-R.I to read out when the player inspects one.
 *
 * Source: the HYG v4.1 catalogue (src/data/hygdata_v41.csv, or the last copy in
 * git history if the file isn't on disk). Pass a path to use another copy:
 *   node src/scripts/generate_star_info.mjs [path/to/hygdata_v41.csv]
 *
 * Per node star (keyed by its HYG id, as in autumn_nodes.json):
 *   name, designation (Bayer / Flamsteed, e.g. "α And" / "Alpha Andromedae"),
 *   con, spect, lumClass (main sequence / giant / …), mag, absmag, distLy,
 *   tempK (from B−V colour, else spectral type), lumSun (bolometric),
 *   radiusSun (Stefan–Boltzmann from those two). A few stars the catalogue
 *   gets badly wrong (big variables) are pinned to published values (OVERRIDES).
 *
 * Derived values are estimates: distances from Hipparcos parallax (uncertain
 * past a few hundred light-years), bolometric corrections from Torres (2010).
 */

import { existsSync, readFileSync, writeFileSync } from 'fs';
import { execSync } from 'child_process';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../..');
const CSV_REL = 'src/data/hygdata_v41.csv';

function readCatalogue() {
  const arg = process.argv[2];
  if (arg) return readFileSync(resolve(arg), 'utf8');
  const local = resolve(ROOT, CSV_REL);
  if (existsSync(local)) return readFileSync(local, 'utf8');
  // It was deleted from the tree (a2804e4); read it from the commit before its deletion
  const removedIn = execSync(`git rev-list -n 1 HEAD -- ${CSV_REL}`, { cwd: ROOT, encoding: 'utf8' }).trim();
  const rev = removedIn ? `${removedIn}^` : 'HEAD';
  console.log(`${CSV_REL} not on disk — reading it from git (${rev})`);
  return execSync(`git show ${rev}:${CSV_REL}`, { cwd: ROOT, maxBuffer: 64 * 1024 * 1024, encoding: 'utf8' });
}

const GREEK = {
  Alp: ['α', 'Alpha'], Bet: ['β', 'Beta'], Gam: ['γ', 'Gamma'], Del: ['δ', 'Delta'], Eps: ['ε', 'Epsilon'],
  Zet: ['ζ', 'Zeta'], Eta: ['η', 'Eta'], The: ['θ', 'Theta'], Iot: ['ι', 'Iota'], Kap: ['κ', 'Kappa'],
  Lam: ['λ', 'Lambda'], Mu: ['μ', 'Mu'], Nu: ['ν', 'Nu'], Xi: ['ξ', 'Xi'], Omi: ['ο', 'Omicron'],
  Pi: ['π', 'Pi'], Rho: ['ρ', 'Rho'], Sig: ['σ', 'Sigma'], Tau: ['τ', 'Tau'], Ups: ['υ', 'Upsilon'],
  Phi: ['φ', 'Phi'], Chi: ['χ', 'Chi'], Psi: ['ψ', 'Psi'], Ome: ['ω', 'Omega'],
};
const GENITIVE = {
  And: 'Andromedae', Peg: 'Pegasi', Psc: 'Piscium', Cet: 'Ceti', Ari: 'Arietis', Tri: 'Trianguli',
  Cas: 'Cassiopeiae', Per: 'Persei', Aqr: 'Aquarii', Scl: 'Sculptoris', Phe: 'Phoenicis',
  PsA: 'Piscis Austrini', Gru: 'Gruis', Cep: 'Cephei', Cyg: 'Cygni', Tau: 'Tauri', Lac: 'Lacertae',
  Equ: 'Equulei', Aql: 'Aquilae', Cap: 'Capricorni', Eri: 'Eridani', For: 'Fornacis', Tuc: 'Tucanae',
};

/** "Alp" + "1" (superscript) → ["α¹ And", "Alpha-1 Andromedae"]; Flamsteed "21" → ["21 And", "21 Andromedae"]. */
function designation(bayer, flam, con) {
  const gen = GENITIVE[con] ?? con;
  const m = /^([A-Z][a-z]{1,2})(\d?)$/.exec(bayer ?? '');
  if (m && GREEK[m[1]]) {
    const sup = m[2] ? '⁰¹²³⁴⁵⁶⁷⁸⁹'[+m[2]] : '';
    return { short: `${GREEK[m[1]][0]}${sup} ${con}`, long: `${GREEK[m[1]][1]}${m[2] ? `-${m[2]}` : ''} ${gen}` };
  }
  if (flam) return { short: `${flam} ${con}`, long: `${flam} ${gen}` };
  return null;
}

/** Luminosity class from the spectral type's roman numeral. */
function lumClass(spect) {
  const rest = (spect ?? '').replace(/^[OBAFGKM][0-9.]*/, '');
  if (/IV/.test(rest)) return 'subgiant';
  if (/III/.test(rest)) return 'giant';
  if (/II/.test(rest)) return 'bright giant';
  if (/I/.test(rest) && !/V/.test(rest)) return 'supergiant';
  if (/V/.test(rest)) return 'main-sequence star';
  return null;
}

/** Effective temperature (K) from B−V (Ballesteros 2012). */
const tempFromCI = (ci) => 4600 * (1 / (0.92 * ci + 1.7) + 1 / (0.92 * ci + 0.62));

/** Temperature by spectral type (main-sequence calibration, interpolated). */
const TYPE_TEMP = [
  ['O5', 42000], ['O9', 33000], ['B0', 30000], ['B2', 22000], ['B5', 15500], ['B8', 12500],
  ['A0', 9700], ['A5', 8200], ['F0', 7200], ['F5', 6500], ['G0', 5900], ['G5', 5600],
  ['K0', 5200], ['K5', 4400], ['M0', 3800], ['M5', 3100], ['M9', 2600],
].map(([t, k]) => ['OBAFGKM'.indexOf(t[0]) * 10 + +t.slice(1), k]);
function tempFromSpect(spect) {
  const m = /^([OBAFGKM])(\d(\.\d)?)?/.exec(spect ?? '');
  if (!m) return null;
  const x = 'OBAFGKM'.indexOf(m[1]) * 10 + (m[2] ? parseFloat(m[2]) : 5);
  for (let i = 1; i < TYPE_TEMP.length; i++) {
    const [x0, k0] = TYPE_TEMP[i - 1], [x1, k1] = TYPE_TEMP[i];
    if (x <= x1) return k0 + (k1 - k0) * Math.max(0, (x - x0) / (x1 - x0));
  }
  return TYPE_TEMP[TYPE_TEMP.length - 1][1];
}

/** Bolometric correction (V band) by temperature — Torres (2010), from Flower (1996). */
function bolometricCorrection(T) {
  const x = Math.log10(T);
  if (x < 3.7) return -0.190537291496456e5 + 0.155144866764412e5 * x - 0.421278819301717e4 * x ** 2 + 0.381476328422343e3 * x ** 3;
  if (x < 3.9) return -0.370510203809015e5 + 0.385672629965804e5 * x - 0.150651486316025e5 * x ** 2 + 0.261724637119416e4 * x ** 3 - 0.170623810323864e3 * x ** 4;
  return -0.118115450538963e6 + 0.137145973583929e6 * x - 0.636233812100225e5 * x ** 2 + 0.147412923260604e5 * x ** 3 - 0.170587278406872e4 * x ** 4 + 0.788731721804990e2 * x ** 5;
}

/** Minimal CSV → objects (quoted fields, "" escapes) — no dependency needed. */
function parseCsv(text) {
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1) rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

/** Published values for stars a single catalogue snapshot misrepresents. */
const OVERRIDES = {
  // Mira: long-period variable; T ≈ 2,900–3,200 K, R ≈ 330–400 R☉, L ≈ 8,400 L☉
  Mira: { tempK: 3000, radiusSun: 330, lumSun: 8400 },
};

const num = (v) => (v === '' || v == null ? null : Number(v));
const round = (v, d = 0) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d);
/** Keep 2–3 significant figures (these are estimates). */
const sig = (v, n = 2) => (v == null || !Number.isFinite(v) || v === 0 ? null : Number(v.toPrecision(n)));

const nodes = JSON.parse(readFileSync(resolve(ROOT, 'public/data/autumn_nodes.json'), 'utf8'));
const want = new Set(nodes.map((n) => String(n.id)));

const rows = parseCsv(readCatalogue());
const out = {};
for (const r of rows) {
  if (!want.has(String(r.id))) continue;
  const node = nodes.find((n) => String(n.id) === String(r.id));
  const dist = num(r.dist); // parsecs; 100000 = unknown
  const distLy = dist && dist < 99999 ? dist * 3.26156 : null;
  const ci = num(r.ci);
  // Colour is the better thermometer for cool stars; for hot O/B stars B−V saturates
  // (and dust reddens it), so their spectral type is more reliable
  const hot = /^[OB]/.test(r.spect ?? '');
  const tempK = !hot && ci != null && ci > -0.4 && ci < 2.2 ? tempFromCI(ci) : tempFromSpect(r.spect) ?? (ci != null ? tempFromCI(ci) : null);
  const absmag = num(r.absmag);
  let lumSun = null, radiusSun = null;
  if (absmag != null && tempK && distLy) {
    const mbol = absmag + bolometricCorrection(tempK);
    lumSun = 10 ** (-0.4 * (mbol - 4.74));
    radiusSun = Math.sqrt(lumSun) * (5772 / tempK) ** 2;
  }
  const name = (r.proper || node?.proper || '').replace(/^"+|"+$/g, '').trim() || null;
  const des = designation(r.bayer, r.flam, r.con || node?.constellationId);
  out[r.id] = {
    name,
    designation: des?.short ?? (r.hip ? `HIP ${r.hip}` : null),
    designationLong: des?.long ?? (r.hip ? `HIP ${r.hip}` : null),
    con: node?.constellationId ?? r.con,
    spect: r.spect || null,
    lumClass: lumClass(r.spect),
    mag: round(num(r.mag), 2),
    absmag: round(absmag, 2),
    distLy: sig(distLy, 2),
    tempK: tempK ? Math.round(tempK / 100) * 100 : null,
    lumSun: sig(lumSun, 2),
    radiusSun: sig(radiusSun, 2),
    ...(name && OVERRIDES[name]),
  };
}

const missing = [...want].filter((id) => !out[id]);
writeFileSync(resolve(ROOT, 'public/data/star_info.json'), JSON.stringify(out, null, 1));
console.log(`${Object.keys(out).length} stars written${missing.length ? `, missing: ${missing.join(', ')}` : ''}`);

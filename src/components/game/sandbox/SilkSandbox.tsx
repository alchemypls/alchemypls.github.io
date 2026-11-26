"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { GravityParams } from "../physics/gravity";
import { SilkConfig, SilkEvent, SilkStar, Vec, silkLength } from "../silk/silkRope";
import { fullnessPercentile, randomSeed } from "../fireworks/fireworkSpec";
import { speedFactor } from "../fx/wake";
import { WarpLayer, createWarpLayer } from "../fx/warpLayer";
import { SpectralClass } from "../fx/starFlame";
import { FlameLayer, createFlameLayer } from "../fx/flameLayer";
import { CAMERA_FOLLOW, FxState, createFx, stepCameraLead, stepFx } from "../render/fx";
import {
  RenderScene, View, createArtLayer, drawFlames, drawGuides, drawLiveFireworks, drawMoth, drawNodes,
  drawSilk, drawSlingshot, drawStrings, drawTieProgress,
  drawStreaks, drawSwarm, renderWarp, toScreen, updateArt,
} from "../render/skyRender";
import { DEFAULT_GAME_TUNING, GameTuning } from "../tuning";
import { MOTH_RADIUS, gravityAt } from "../sim/flight";
import { addPiece, clearArt, emptyArt, loadArt, restoreArt, saveArt, testChain } from "../sim/run";
import { loadJson, saveJson, useIsClient } from "../io";
import {
  ConstellationLine, World, createWorld, holdStart, knottedStars, launch, loadSky, predictCoast, recall,
  spawnAbove, stepWorld,
} from "../sim/world";
import { CONSTELLATION_NAMES, ConstellationFeature, Sky, buildSky } from "../sim/sky";
import { GameStar } from "../types";

/**
 * Sandbox stand-in for real star data: cycle spectral classes so presets show
 * a spread of flame colours. The game will use each star's actual type.
 */
const SPECT_CYCLE: SpectralClass[] = ["G", "B", "K", "A", "M", "F", "O"];

// ─── Sandbox setup ────────────────────────────────────────────────────────────

const FIXED_DT = 1 / 120;
const MAX_SUBSTEPS = 10;
const VIEW_PADDING = 8;

/** `lines`: the constellation's "correct" figure (star index pairs), shown as red strings once tied. */
type Preset = { name: string; stars: [number, number][]; lines: [number, number][] };

/** Real constellations from the game's data (autumn sky), played in the whole sky around them. */
const SKY_PRESETS = Object.entries(CONSTELLATION_NAMES).map(([id, name]) => ({ id, name }));

/** Same set of constellations the live game loads. */
async function loadSkyData(): Promise<Sky> {
  const [nodes, consts] = await Promise.all([
    fetch("/data/autumn_nodes.json").then((r) => r.json()) as Promise<GameStar[]>,
    fetch("/data/constellations.json").then((r) => r.json()) as Promise<{ features: ConstellationFeature[] }>,
  ]);
  return buildSky(nodes, consts.features);
}

const PRESETS: Preset[] = [
  { name: "Single", stars: [[0, 0]], lines: [] },
  { name: "Pair", stars: [[-8, 0], [8, 0]], lines: [[0, 1]] },
  { name: "Triangle", stars: [[-10, -6], [10, -6], [0, 10]], lines: [[0, 1], [1, 2], [2, 0]] },
  { name: "Chain", stars: [[-20, 2], [-10, 6], [0, 3], [9, -3], [18, 2]], lines: [[0, 1], [1, 2], [2, 3], [3, 4]] },
  { name: "Tight cluster", stars: [[-3, 0], [3, 0], [0, 5], [0, -5]], lines: [[0, 2], [2, 1], [1, 3], [3, 0]] },
];

/** Sim tuning (flight, silk, run) plus the sandbox's look-and-feel settings. */
/** The game's tuning plus sandbox-only knobs. */
interface Tuning extends GameTuning {
  /** Shape presets: every star's radius (sky stars are sized by magnitude). */
  starRadius: number;
  timeScale: number;
}

const DEFAULT_TUNING: Tuning = { ...DEFAULT_GAME_TUNING, starRadius: 2.5, timeScale: 1 };

const TUNING_KEY = "silk-sandbox-tuning";

/** Saved tuning over the defaults (nested groups merged), so new settings get defaults. */
function mergeTuning(saved: Partial<Tuning>): Tuning {
  return {
    ...DEFAULT_TUNING,
    ...saved,
    gravity: { ...DEFAULT_TUNING.gravity, ...(saved.gravity ?? {}) },
    silk: { ...DEFAULT_TUNING.silk, ...(saved.silk ?? {}) },
  };
}

const PREDICT_SECONDS = 1.5;
const ARROW_BASE = 12;  // px — arrows start outside the moth sprite
const ARROW_SCALE = 60; // px per "full thrust" of acceleration

/**
 * Where the moth would coast with no input — a debug guide, so recomputed
 * ~12×/s rather than every frame (it clones and steps the whole silk).
 */
function predictPath(s: Sim): Vec[] {
  const now = performance.now();
  if (predCache.pts && now - predCache.at < 80) return predCache.pts;
  predCache.at = now;
  predCache.pts = predictCoast(s.world, s.tuning, PREDICT_SECONDS, s.world.silk.hold);
  return predCache.pts;
}
const predCache = { at: 0, pts: null as Vec[] | null };

/** Gravity on the moth right now (arrow + readout). */
function gravityNow(s: Sim) {
  const w = s.world;
  return gravityAt(w.flight.moth, w.stars, knottedStars(w), s.tuning);
}

interface HudSnapshot {
  phase: string;
  wraps: string[];
  knots: string[];
  length: number;
  speed: number;
  cap: number;
  boosting: boolean;
  holding: boolean;
  holdEnded: string;
  warpFactor: number;
  tie: string | null;
  active: string;
  releasedFor: number;
  swingRadius: number;
  dist: number;
  stretch: number;
  pull: number;
  grav: number;
  playerSeed: string;
  runs: number;
  pieces: number;
  paused: boolean;
  log: string[];
}

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function makeStars(preset: Preset, r: number): SilkStar[] {
  return preset.stars.map(([x, y], i) => ({ id: LETTERS[i], x, y, r }));
}

const shapeLines = (preset: Preset): ConstellationLine[] => preset.lines.map(([a, b]) => ({ a, b }));

/** A star's name for the log / HUD (sky stars by proper name, else id). */
const starLabel = (st: SilkStar | undefined) => (st as { name?: string } | undefined)?.name ?? st?.id ?? "?";

function describe(e: SilkEvent, stars: SilkStar[]): string {
  const id = "star" in e ? starLabel(stars[e.star]) : "";
  switch (e.type) {
    case "wrap": return `wrap ${id} ${e.dir > 0 ? "ccw" : "cw"}`;
    case "unwrap": return `unwrap ${id}`;
    case "knot": return `KNOT ${id}`;
    case "release": return `release → ${id}`;
    case "miss": return `missed ${id} (out of reach)`;
    case "land": return `land on ${id}`;
    case "pop": return `pop ${id}`;
    case "complete": return "CONSTELLATION COMPLETE";
    case "recall": return "recall";
    case "drop": return "dropped the silk (let go too early)";
  }
}

// ─── Art storage ──────────────────────────────────────────────────────────────

const ART_KEY = "silk-sandbox-art";

// ─── Component ────────────────────────────────────────────────────────────────

/** Resize every star (shape presets only; sky stars are sized by magnitude). */
function setStarRadius(stars: { r: number }[], r: number) {
  for (const st of stars) st.r = r;
}

/** Client only: the sandbox reads saved tuning and sizes canvases from the window on its first render. */
export default function SilkSandbox() {
  return useIsClient() ? <SilkSandboxView /> : null;
}

function SilkSandboxView() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  /** Finished art, redrawn only when it changes (sits under the live canvas). */
  const bgCanvasRef = useRef<HTMLCanvasElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const [presetIdx, setPresetIdx] = useState(2);
  // Keep your tuning across refreshes
  const [tuning, setTuning] = useState<Tuning>(() => {
    const saved = loadJson(TUNING_KEY);
    return saved ? mergeTuning(saved as Partial<Tuning>) : DEFAULT_TUNING;
  });
  const [showDebug, setShowDebug] = useState(true);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  /** Settings JSON shown when the clipboard isn't available. */
  const [exportText, setExportText] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    saveJson(TUNING_KEY, tuning);
  }, [tuning]);

  const copySettings = async () => {
    const text = JSON.stringify(tuning, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setExportText(text);
    }
  };

  // Simulation state lives in refs — React only renders the panels. The
  // game itself is `world` (pure sim); the rest is input, effects and view.
  const sim = useRef({
    world: createWorld(DEFAULT_TUNING) as World,
    mouse: { x: 0, y: 0 } as Vec,
    keys: new Set<string>(),
    mouseHeld: false,
    /** Pointer that's holding (captured on the canvas), and why the last hold ended. */
    holdPointer: -1,
    holdEnded: "",
    fx: createFx() as FxState,
    paused: false,
    stepRequests: 0,
    log: [] as string[],
    /** Flame colour per star (index-aligned with `world.stars`). */
    starClass: [] as SpectralClass[],
    /** Real sky data (loaded on mount), the constellation in play ("" = shape preset) and its stars. */
    sky: null as Sky | null,
    group: "",
    focus: [] as number[],
    view: { scale: 20, cx: 0, cy: 0, w: 0, h: 0 } as View,
    warp: null as WarpLayer | null,
    flames: null as FlameLayer | null,
    tuning: DEFAULT_TUNING,
    showDebug: true,
  });

  // Mirror the panel state into the sim (after render, before the effects below)
  const presetIdxRef = useRef(presetIdx);
  useLayoutEffect(() => {
    presetIdxRef.current = presetIdx;
    sim.current.tuning = tuning;
    sim.current.showDebug = showDebug;
  });

  /** Move what the world reported into the log, and save the art if it changed. */
  const drain = () => {
    const s = sim.current;
    const w = s.world;
    for (const n of w.out) {
      s.log.unshift(typeof n === "string"
        ? (n.startsWith("SLINGSHOT") ? `${w.time.toFixed(2).padStart(6)}  ${n}` : `        ${n}`)
        : n.type === "slam"
          ? `${w.time.toFixed(2).padStart(6)}  SLAM star ${n.star} at ${n.speed.toFixed(1)}`
          : `${w.time.toFixed(2).padStart(6)}  ${describe(n, w.stars)}`);
    }
    w.out = [];
    if (s.log.length > 14) s.log.length = 14;
    if (w.run.artDirty) { saveArt(ART_KEY, w.run.art); w.run.artDirty = false; }
  };

  const runChain = () => {
    const w = sim.current.world;
    testChain(w.run, w.stars, w.time, sim.current.group);
    drain();
  };

  const wipeArt = () => {
    clearArt(sim.current.world.run);
    drain();
  };

  /** Pretend to be someone else: new player seed. */
  const newPlayer = () => {
    const w = sim.current.world;
    w.run.art = emptyArt();
    w.run.fireworks = [];
    runChain();
  };

  // Load this player's art (and seed) on mount — already-finished pieces
  // appear on their settled frame.
  useEffect(() => {
    const run = sim.current.world.run;
    restoreArt(run, loadArt(ART_KEY));
    saveArt(ART_KEY, run.art);
    // Score the design catalogue in the background so the first pop doesn't hitch
    const id = setTimeout(() => fullnessPercentile(50), 300);
    return () => clearTimeout(id);
  }, []);

  // Real sky data for the sky presets
  /** Stars per sky constellation, once the sky data is in (null until then). */
  const [skyCounts, setSkyCounts] = useState<Record<string, number> | null>(null);
  const skyReady = skyCounts !== null;
  useEffect(() => {
    loadSkyData().then((sky) => {
      sim.current.sky = sky;
      for (const w of sky.warnings) sim.current.log.unshift(`sky: ${w}`);
      setSkyCounts(Object.fromEntries([...sky.groups].map(([id, stars]) => [id, stars.length])));
    }).catch((e) => sim.current.log.unshift(`sky data failed: ${e}`));
  }, []);

  const resetWorld = (idx: number, r: number) => {
    const s = sim.current;
    const skyPreset = SKY_PRESETS[idx - PRESETS.length];
    if (skyPreset) {
      // The whole sky is in play; the view frames this constellation
      const sky = s.sky;
      if (!sky) return;
      const focus = sky.groups.get(skyPreset.id) ?? [];
      s.group = skyPreset.id;
      s.focus = focus;
      s.starClass = sky.stars.map((st) => st.cls);
      loadSky(s.world, sky.stars, sky.lines, s.tuning, spawnAbove(focus.map((i) => sky.stars[i])));
      // Camera starts on the moth
      Object.assign(s.view, { scale: SKY_VIEW_SCALE, cx: s.world.flight.moth.x, cy: s.world.flight.moth.y });
    } else {
      const preset = PRESETS[idx];
      const stars = makeStars(preset, r);
      s.group = "";
      s.focus = stars.map((_, i) => i);
      s.starClass = stars.map((_, i) => SPECT_CYCLE[(i * 3 + idx) % SPECT_CYCLE.length]);
      loadSky(s.world, stars, shapeLines(preset), s.tuning);
    }
    s.log = [];
  };

  // Rebuild the world when the preset changes (or the sky data arrives)
  useEffect(() => {
    resetWorld(presetIdx, sim.current.tuning.starRadius);
  }, [presetIdx, skyReady]);

  // Star radius changes apply live to shape presets (keeps the silk; useful
  // for feel-testing) — sky stars are sized by magnitude
  useEffect(() => {
    if (sim.current.group) return;
    setStarRadius(sim.current.world.stars, tuning.starRadius);
  }, [tuning.starRadius]);

  // Poke at the live sim from the devtools console: window.__silk
  useEffect(() => {
    (window as unknown as { __silk: typeof sim.current }).__silk = sim.current;
  }, []);

  /** Slingshot off a wound-up finished star; false if nothing to launch. */
  const launchSlingshot = (): boolean => {
    const s = sim.current;
    const ok = launch(s.world, s.tuning);
    drain();
    return ok;
  };

  // ── Input ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    const s = sim.current;
    const onKeyDown = (e: KeyboardEvent) => {
      // Let focused panel controls keep their own keys; checkboxes/buttons don't
      // swallow flight keys (arrows still belong to a focused slider)
      const el = e.target;
      if (el instanceof HTMLSelectElement) return;
      if (el instanceof HTMLInputElement) {
        if (el.type === "text" || el.type === "number") return;
        if (el.type === "range" && e.key.startsWith("Arrow")) return;
      }
      const k = e.key.toLowerCase();
      s.keys.add(k);
      if (k === "p") s.paused = !s.paused;
      if (k === ".") { s.paused = true; s.stepRequests++; }
      if (k === "r") { recall(s.world, s.tuning); drain(); }
      if (k === "t") resetWorld(presetIdxRef.current, s.tuning.starRadius);
      if (k === "f" && !e.repeat) {
        // Random firework at the cursor
        addPiece(s.world.run, {
          seed: randomSeed(), x: s.mouse.x, y: s.mouse.y, size: s.tuning.fireworkSize,
          rotation: Math.random() * Math.PI * 2,
        }, s.tuning);
        drain();
      }
      if (k === " ") {
        e.preventDefault();
        if (!e.repeat) { holdStart(s.world, s.tuning); drain(); }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      s.keys.delete(k);
      if (k === " ") launchSlingshot(); // letting go of the hold launches when wound up
    };
    // The hold ends only when the same pointer that started it lifts (or the
    // browser cancels it) — pointer events with capture, so mice, pens and
    // trackpads all behave; the reason is kept for the readout
    const endHold = (why: string) => {
      const wasHeld = s.mouseHeld;
      s.mouseHeld = false;
      s.holdPointer = -1;
      if (wasHeld) {
        s.holdEnded = why;
        if (!launchSlingshot()) {
          const w = s.world;
          const ph = w.silk.phase;
          if (ph === "fetch" || ph === "flying") s.log.unshift(`${w.time.toFixed(2).padStart(6)}  hold ended: ${why}`);
        }
      }
    };
    const onPointerUp = (e: PointerEvent) => { if (e.pointerId === s.holdPointer) endHold(`${e.pointerType} released`); };
    const onPointerCancel = (e: PointerEvent) => { if (e.pointerId === s.holdPointer) endHold(`${e.pointerType} cancelled`); };
    const onBlur = () => { s.keys.clear(); if (s.mouseHeld) endHold("window lost focus"); };
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerCancel);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  const toWorld = (px: number, py: number): Vec => {
    const v = sim.current.view;
    return { x: (px - v.w / 2) / v.scale + v.cx, y: -(py - v.h / 2) / v.scale + v.cy };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    sim.current.mouse = toWorld(e.nativeEvent.offsetX, e.nativeEvent.offsetY);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const s = sim.current;
    s.mouse = toWorld(e.nativeEvent.offsetX, e.nativeEvent.offsetY);
    if (e.button === 0) {
      // Click again while wound up on a finished star → launch
      if (holdStart(s.world, s.tuning) === "release") {
        // Capture this pointer so only its own release ends the hold
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
        s.mouseHeld = true;
        s.holdPointer = e.pointerId;
        s.holdEnded = "";
      }
    }
    if (e.button === 2) recall(s.world, s.tuning);
    drain();
  };

  // ── Loop ───────────────────────────────────────────────────────────────────
  useEffect(() => {
    const live = sim.current; // the sim object itself never changes; the cleanup uses this
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    // Background art goes through the warp shader (null → drawn unwarped)
    sim.current.warp = bgCanvasRef.current ? createWarpLayer(bgCanvasRef.current) : null;
    // Plasma star flames (null → no WebGL, no flames)
    sim.current.flames = createFlameLayer();
    let raf = 0;
    let last = performance.now();
    let acc = 0;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sim.current.view.w = w;
      sim.current.view.h = h;
      sim.current.warp?.resize(w, h, dpr);
    };
    resize();
    window.addEventListener("resize", resize);

    const physicsStep = (dt: number) => {
      const s = sim.current;
      const t = s.tuning;
      const w = s.world;
      const f = w.flight;
      let ix = 0, iy = 0;
      if (s.keys.has("w") || s.keys.has("arrowup")) iy += 1;
      if (s.keys.has("s") || s.keys.has("arrowdown")) iy -= 1;
      if (s.keys.has("a") || s.keys.has("arrowleft")) ix -= 1;
      if (s.keys.has("d") || s.keys.has("arrowright")) ix += 1;
      const il = Math.hypot(ix, iy);
      if (il > 0) { ix /= il; iy /= il; }

      // The game: flight, silk (hold = left mouse or space), run — kept on screen
      const v = s.view;
      // (sky presets: the camera follows instead, no walls)
      stepWorld(w, { ix, iy, boost: s.keys.has("shift"), hold: s.mouseHeld || s.keys.has(" ") }, t, dt,
        s.group ? undefined : { cx: v.cx, cy: v.cy, hw: v.w / 2 / v.scale, hh: v.h / 2 / v.scale });
      // Animation, embers, wake, glitter
      stepFx(s.fx, w, il > 0, t, dt, s.view.scale);
      if (s.group) followView(s.view, s.fx, f.moth, f.vel, t, dt);
      drain();
    };

    const frame = (now: number) => {
      const s = sim.current;
      const real = Math.min(0.1, (now - last) / 1000);
      last = now;

      if (!s.paused) {
        acc += real * s.tuning.timeScale;
        let n = 0;
        while (acc >= FIXED_DT && n < MAX_SUBSTEPS) { physicsStep(FIXED_DT); acc -= FIXED_DT; n++; }
        if (n === MAX_SUBSTEPS) acc = 0;
      } else {
        acc = 0;
        while (s.stepRequests > 0) { physicsStep(FIXED_DT); s.stepRequests--; }
      }

      if (!s.group) fitView(s.view, s.focus.map((i) => s.world.stars[i]).filter(Boolean));
      draw(ctx, s);
      renderWarp(bg, s);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      live.warp?.dispose();
      live.warp = null;
      live.flames?.dispose();
      live.flames = null;
    };
  }, []);

  // ── HUD snapshot (10 Hz) ───────────────────────────────────────────────────
  useEffect(() => {
    const id = setInterval(() => {
      const s = sim.current;
      const w = s.world, f = w.flight, silk = w.silk;
      setHud({
        phase: silk.phase,
        wraps: silk.wraps.map((wr) =>
          `${starLabel(w.stars[wr.star])} ${wr.dir > 0 ? "ccw" : "cw "} ${((wr.arc * 180) / Math.PI).toFixed(0).padStart(4)}°`),
        knots: silk.knots.map((k) => starLabel(w.stars[k.star])),
        length: silkLength(silk, w.stars, f.moth),
        speed: Math.hypot(f.vel.x, f.vel.y),
        cap: f.speedCapNow,
        holding: s.mouseHeld || s.keys.has(" "),
        holdEnded: s.holdEnded,
        warpFactor: speedFactor(Math.hypot(f.vel.x, f.vel.y), s.tuning.boostMaxSpeed),
        boosting: f.boosting,
        tie: silk.tie ? starLabel(w.stars[silk.tie.star]) : null,
        dist: silk.tension.dist,
        active: silk.activeTension,
        releasedFor: silk.releasedFor,
        swingRadius: silk.swingRadius,
        stretch: silk.tension.stretch,
        pull: Math.hypot(silk.tension.ax, silk.tension.ay),
        grav: gravityNow(s).len,
        playerSeed: w.run.art.playerSeed.toString(16).padStart(8, "0"),
        runs: w.run.art.runs,
        pieces: w.run.art.pieces.length,
        paused: s.paused,
        log: [...s.log],
      });
    }, 100);
    return () => clearInterval(id);
  }, []);

  const setSilk = (patch: Partial<SilkConfig>) =>
    setTuning((t) => ({ ...t, silk: { ...t.silk, ...patch } }));
  const setGravity = (patch: Partial<GravityParams>) =>
    setTuning((t) => ({ ...t, gravity: { ...t.gravity, ...patch } }));

  return (
    <div ref={rootRef} className="fixed inset-0 bg-[#05060a] text-neutral-200 select-none">
      <canvas ref={bgCanvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full block cursor-crosshair touch-none select-none"
        onPointerMove={onPointerMove}
        onPointerDown={onPointerDown}
        onContextMenu={(e) => e.preventDefault()}
      />

      {exportText && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/60" onClick={() => setExportText(null)}>
          <div className="w-[min(560px,90vw)] rounded bg-neutral-900 p-3 text-xs" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 text-neutral-300">Clipboard blocked — select all and copy:</div>
            <textarea
              readOnly
              className="h-80 w-full rounded bg-black p-2 font-mono text-[11px] text-neutral-200"
              value={exportText}
              onFocus={(e) => e.currentTarget.select()}
              autoFocus
            />
            <div className="mt-2 text-right"><Button onClick={() => setExportText(null)}>Close</Button></div>
          </div>
        </div>
      )}

      {/* State readout */}
      <div className="absolute top-3 left-3 w-80 rounded bg-black/70 p-3 font-mono text-xs leading-5 pointer-events-none">
        <div className="text-neutral-400">SILK SANDBOX</div>
        {hud && (
          <>
            <div>
              hold {hud.holding ? <span className="text-emerald-300">● held</span> : <span className="text-neutral-500">○ up</span>}
              {!hud.holding && hud.holdEnded && <span className="text-neutral-500"> (last: {hud.holdEnded})</span>}
            </div>
            <div>phase <span className="text-amber-300">{hud.phase}</span>{hud.paused && <span className="text-red-400"> · PAUSED</span>}</div>
            <div>silk length {hud.length.toFixed(1)}</div>
            <div>
              moth speed {hud.speed.toFixed(1)} / {hud.cap.toFixed(1)}
              {hud.boosting && <span className="text-orange-300"> · THRUST</span>}
              <span className="text-neutral-500"> · warp {hud.warpFactor.toFixed(2)}</span>
              {hud.speed > tuning.maxSpeed + 0.05 && <span className="text-cyan-300"> · momentum +{(hud.speed - tuning.maxSpeed).toFixed(1)}</span>}
            </div>
            {hud.phase === "anchored" && (hud.tie ? (
              <div>
                tying <span className="text-amber-300">{hud.tie}</span> ·{" "}
                <span className={hud.active === "elastic" ? "text-pink-300" : hud.active === "reel" ? "text-orange-300" : hud.active === "swing" ? "text-sky-300" : ""}>
                  {hud.active}
                </span>
                {hud.active === "reel" &&
                  <span className="text-neutral-500"> (swing in {Math.max(0, tuning.silk.swingDelay - hud.releasedFor).toFixed(1)}s)</span>}
                {" "}· dist {hud.dist.toFixed(1)}
                {hud.active === "elastic" && ` / ${tuning.silk.restLength}`}
                {hud.active === "swing" && ` from centre / rail ${hud.swingRadius.toFixed(1)}`}
                {tuning.silk.maxLength > 0 && ` (max ${tuning.silk.maxLength})`}
                {hud.stretch > 0 && <span className="text-orange-300"> +{hud.stretch.toFixed(1)}</span>}
                {hud.pull > 0 && <span className="text-orange-300"> · pull {hud.pull.toFixed(0)}</span>}
              </div>
            ) : (
              <div className="text-cyan-300">searching · silk free</div>
            ))}
            {tuning.gravityOn && (
              <div>
                gravity pull <span className="text-violet-300">{hud.grav.toFixed(1)}</span>
                <span className="text-neutral-500"> ({((hud.grav / tuning.accel) * 100).toFixed(0)}% of thrust)</span>
              </div>
            )}
            <div>knots [{hud.knots.join(" ")}]</div>
            <div className="mt-1 text-neutral-400">wraps (pin → moth)</div>
            {hud.wraps.length === 0 ? <div className="text-neutral-600">—</div> :
              hud.wraps.map((w, i) => <div key={i} className="whitespace-pre">{w}</div>)}
            <div className="mt-1 text-neutral-400">events</div>
            {hud.log.map((l, i) => (
              <div key={i} className={`whitespace-pre ${l.includes("KNOT") || l.includes("COMPLETE") ? "text-amber-300" : ""}`}>{l}</div>
            ))}
          </>
        )}
      </div>

      {/* Controls */}
      <div className="absolute top-3 right-3 w-64 max-h-[calc(100vh-1.5rem)] overflow-y-auto rounded bg-black/70 p-3 text-xs space-y-2">
        <label className="flex items-center justify-between gap-2">
          <span>Preset</span>
          <select
            className="bg-neutral-900 border border-neutral-700 rounded px-1 py-0.5"
            value={presetIdx}
            onChange={(e) => setPresetIdx(Number(e.target.value))}
          >
            {PRESETS.map((p, i) => <option key={p.name} value={i}>{p.name}</option>)}
            <optgroup label="Real sky">
              {SKY_PRESETS.map((p, i) => (
                <option key={p.id} value={PRESETS.length + i} disabled={!skyReady}>
                  {p.name}{skyCounts ? ` (${skyCounts[p.id] ?? 0})` : ""}
                </option>
              ))}
            </optgroup>
          </select>
        </label>

        <Slider label="Time scale" value={tuning.timeScale} min={0.05} max={1} step={0.05}
          onChange={(v) => setTuning((t) => ({ ...t, timeScale: v }))} />
        <Slider label="Star radius" value={tuning.starRadius} min={0.3} max={3} step={0.1}
          onChange={(v) => setTuning((t) => ({ ...t, starRadius: v }))} />
        <Slider label="Moth glow" value={tuning.mothGlow} min={0} max={3} step={0.1}
          onChange={(v) => setTuning((t) => ({ ...t, mothGlow: v }))} />
        <Slider label="Moth size (px)" value={tuning.mothSpan} min={20} max={120} step={2}
          onChange={(v) => setTuning((t) => ({ ...t, mothSpan: v }))} />
        <Slider label="Wingbeat rate ×" value={tuning.beatRate} min={0.25} max={3} step={0.05}
          onChange={(v) => setTuning((t) => ({ ...t, beatRate: v }))} />
        <Slider label="Glide when coasting" value={tuning.glide} min={0} max={1} step={0.05}
          onChange={(v) => setTuning((t) => ({ ...t, glide: v }))} />
        <Slider label="Butterfly size (px)" value={tuning.bflySpan} min={12} max={100} step={2}
          onChange={(v) => setTuning((t) => ({ ...t, bflySpan: v }))} />
        <Slider label="Butterfly wingbeat ×" value={tuning.bflyBeat} min={0.5} max={5} step={0.1}
          onChange={(v) => setTuning((t) => ({ ...t, bflyBeat: v }))} />
        <Slider label="Moth max speed" value={tuning.maxSpeed} min={2} max={30} step={0.5}
          onChange={(v) => setTuning((t) => ({ ...t, maxSpeed: v }))} />
        <Slider label="Thruster max speed (Shift)" value={tuning.boostMaxSpeed} min={2} max={40} step={0.5}
          onChange={(v) => setTuning((t) => ({ ...t, boostMaxSpeed: v }))} />
        <Slider label="Thruster push ×" value={tuning.boostAccel} min={1} max={4} step={0.1}
          onChange={(v) => setTuning((t) => ({ ...t, boostAccel: v }))} />
        <Slider label="Thruster ease-off" value={tuning.boostFalloff} min={1} max={30} step={0.5}
          onChange={(v) => setTuning((t) => ({ ...t, boostFalloff: v }))} />
        <Slider label="Thruster energy (s)" value={tuning.boostEnergy} min={1} max={20} step={0.5}
          onChange={(v) => setTuning((t) => ({ ...t, boostEnergy: v }))} />
        <Slider label="Recharge delay (s)" value={tuning.boostRegenDelay} min={0} max={5} step={0.1}
          onChange={(v) => setTuning((t) => ({ ...t, boostRegenDelay: v }))} />
        <Slider label="Recharge rate (s per s)" value={tuning.boostRegenRate} min={0.25} max={10} step={0.25}
          onChange={(v) => setTuning((t) => ({ ...t, boostRegenRate: v }))} />
        <Slider label="Slingshot base boost" value={tuning.slingBase} min={0} max={10} step={0.5}
          onChange={(v) => setTuning((t) => ({ ...t, slingBase: v }))} />
        <Slider label="Slingshot boost per tier" value={tuning.slingPerTier} min={0} max={10} step={0.5}
          onChange={(v) => setTuning((t) => ({ ...t, slingPerTier: v }))} />
        <Slider label="Slingshot free thrust (s)" value={tuning.slingFreeBoost} min={0} max={6} step={0.25}
          onChange={(v) => setTuning((t) => ({ ...t, slingFreeBoost: v }))} />
        <Slider label="Moth accel" value={tuning.accel} min={5} max={80} step={1}
          onChange={(v) => setTuning((t) => ({ ...t, accel: v }))} />
        <div className="border-t border-neutral-800 pt-2 text-neutral-400">Momentum (0.97 / off / 0 = before)</div>
        <Slider label="Glide drag (coasting)" value={tuning.drag} min={0.85} max={0.999} step={0.001}
          onChange={(v) => setTuning((t) => ({ ...t, drag: v }))} />
        <Slider label="Brake drag (steer against)" value={tuning.brakeDrag} min={0.85} max={0.999} step={0.001}
          onChange={(v) => setTuning((t) => ({ ...t, brakeDrag: v }))} />
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={tuning.softCap}
            onChange={(e) => setTuning((t) => ({ ...t, softCap: e.target.checked }))} />
          Soft top speed (keep momentum past it)
        </label>
        <Slider label="Over-top-speed bleed (/s²)" value={tuning.overspeedBleed} min={0} max={30} step={0.5}
          onChange={(v) => setTuning((t) => ({ ...t, overspeedBleed: v }))} />
        <Slider label="Knot kick (speed)" value={tuning.knotKick} min={0} max={8} step={0.25}
          onChange={(v) => setTuning((t) => ({ ...t, knotKick: v }))} />
        <Slider label="Knot kick top speed +" value={tuning.knotKickCap} min={0} max={8} step={0.25}
          onChange={(v) => setTuning((t) => ({ ...t, knotKickCap: v }))} />
        <Slider label="Knot kick lasts (s)" value={tuning.knotKickSeconds} min={0} max={5} step={0.25}
          onChange={(v) => setTuning((t) => ({ ...t, knotKickSeconds: v }))} />
        <Slider label="Swing keep (× peak on knot)" value={tuning.swingKeep} min={0} max={1.2} step={0.05}
          onChange={(v) => setTuning((t) => ({ ...t, swingKeep: v }))} />
        <Slider label="Camera lead (s)" value={tuning.camLead} min={0} max={1.5} step={0.05}
          onChange={(v) => setTuning((t) => ({ ...t, camLead: v }))} />
        <Slider label="Camera lead max (× screen)" value={tuning.camLeadMax} min={0} max={0.4} step={0.01}
          onChange={(v) => setTuning((t) => ({ ...t, camLeadMax: v }))} />
        <Slider label="Camera pull-back at rush" value={tuning.camZoomOut} min={0} max={0.5} step={0.01}
          onChange={(v) => setTuning((t) => ({ ...t, camZoomOut: v }))} />

        <div className="border-t border-neutral-800 pt-2">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={tuning.gravityOn}
              onChange={(e) => setTuning((t) => ({ ...t, gravityOn: e.target.checked }))} />
            Star gravity
          </label>
        </div>
        <Slider label="Gravity strength (G)" value={tuning.gravity.G} min={0} max={400} step={5}
          onChange={(v) => setGravity({ G: v })} />
        <Slider label="Well radius" value={tuning.gravity.wellRadius} min={2} max={30} step={0.5}
          onChange={(v) => setGravity({ wellRadius: v })} />
        <Slider label="Min distance (softening)" value={tuning.gravity.minDist} min={0.3} max={5} step={0.1}
          onChange={(v) => setGravity({ minDist: v })} />
        <Slider label="Falloff (2 = 1/d², 1 = 1/d, 0 = flat)" value={tuning.gravity.falloff} min={0} max={2} step={0.1}
          onChange={(v) => setGravity({ falloff: v })} />
        <Slider label="Edge fade" value={tuning.gravity.edgeFade} min={0} max={1} step={0.05}
          onChange={(v) => setGravity({ edgeFade: v })} />
        <Slider label="Knotted star pull ×" value={tuning.gravity.scannedFactor} min={0} max={1} step={0.05}
          onChange={(v) => setGravity({ scannedFactor: v })} />

        <div className="border-t border-neutral-800 pt-2" />
        <div className="text-neutral-400">Silk: hold = elastic, release = reel, then swing</div>
        <Slider label="Rest length" value={tuning.silk.restLength} min={1} max={40} step={0.5}
          onChange={(v) => setSilk({ restLength: v })} />
        <Slider label="Stiffness" value={tuning.silk.stiffness} min={0} max={30} step={0.5}
          onChange={(v) => setSilk({ stiffness: v })} />
        <Slider label="Damping" value={tuning.silk.damping} min={0} max={8} step={0.25}
          onChange={(v) => setSilk({ damping: v })} />
        <Slider label="Reel force" value={tuning.silk.reelForce} min={0} max={60} step={1}
          onChange={(v) => setSilk({ reelForce: v })} />
        <Slider label="Reel stops within" value={tuning.silk.reelMinDist} min={0} max={10} step={0.25}
          onChange={(v) => setSilk({ reelMinDist: v })} />
        <Slider label="Swing after release (s)" value={tuning.silk.swingDelay} min={0} max={3} step={0.05}
          onChange={(v) => setSilk({ swingDelay: v })} />
        <Slider label="Star buffer" value={tuning.silk.starBuffer} min={0} max={4} step={0.1}
          onChange={(v) => setSilk({ starBuffer: v })} />
        <Slider label="Max length while tying (0 = ∞)" value={tuning.silk.maxLength} min={0} max={40} step={0.5}
          onChange={(v) => setSilk({ maxLength: v })} />

        <div className="border-t border-neutral-800 pt-2" />
        <Slider label="Butterfly speed" value={tuning.silk.butterflySpeed} min={5} max={80} step={1}
          onChange={(v) => setSilk({ butterflySpeed: v })} />
        <Slider label="Latch range (0 = ∞)" value={tuning.silk.latchRange} min={0} max={20} step={0.5}
          onChange={(v) => setSilk({ latchRange: v })} />
        <Slider label="Fire speed" value={tuning.silk.fireSpeed} min={5} max={120} step={1}
          onChange={(v) => setSilk({ fireSpeed: v })} />
        <Slider label="Fire ramp (× per star)" value={tuning.silk.fireRamp} min={1} max={1.5} step={0.01}
          onChange={(v) => setSilk({ fireRamp: v })} />
        <Slider label="Fire speed max" value={tuning.silk.fireSpeedMax} min={20} max={400} step={5}
          onChange={(v) => setSilk({ fireSpeedMax: v })} />

        <label className="flex items-center gap-2">
          <input type="checkbox" checked={showDebug} onChange={(e) => setShowDebug(e.target.checked)} />
          Debug geometry
        </label>

        <div className="flex gap-1 pt-1">
          <Button onClick={() => { sim.current.paused = !sim.current.paused; }}>Pause</Button>
          <Button onClick={() => { sim.current.paused = true; sim.current.stepRequests++; }}>Step</Button>
          <Button onClick={() => { recall(sim.current.world, sim.current.tuning); drain(); }}>Recall</Button>
          <Button onClick={() => resetWorld(presetIdx, tuning.starRadius)}>Reset</Button>
        </div>
        <div className="flex gap-1">
          <Button onClick={() => setTuning(DEFAULT_TUNING)}>Default tuning</Button>
          <Button onClick={copySettings}>{copied ? "Copied!" : "Copy settings"}</Button>
        </div>

        <div className="border-t border-neutral-800 pt-2 text-neutral-400">Fireworks</div>
        <Slider label="Firework size" value={tuning.fireworkSize} min={3} max={16} step={0.5}
          onChange={(v) => setTuning((t) => ({ ...t, fireworkSize: v }))} />
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={tuning.washi}
            onChange={(e) => setTuning((t) => ({ ...t, washi: e.target.checked }))} />
          Washi paper background
        </label>
        <div className="border-t border-neutral-800 pt-2 text-neutral-400">Moth wake</div>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={tuning.warp}
            onChange={(e) => setTuning((t) => ({ ...t, warp: e.target.checked }))} />
          Speed warp (background art)
        </label>
        <Slider label="Warp strength" value={tuning.warpStrength} min={0} max={3} step={0.1}
          onChange={(v) => setTuning((t) => ({ ...t, warpStrength: v }))} />
        <Slider label="Wake length (s)" value={tuning.wakeSeconds} min={0.2} max={5} step={0.1}
          onChange={(v) => setTuning((t) => ({ ...t, wakeSeconds: v }))} />
        <Slider label="Full rush at speed" value={tuning.rushSpeed} min={10} max={50} step={1}
          onChange={(v) => setTuning((t) => ({ ...t, rushSpeed: v }))} />
        <Slider label="Wake stretch at rush ×" value={tuning.wakeStretch} min={0} max={4} step={0.1}
          onChange={(v) => setTuning((t) => ({ ...t, wakeStretch: v }))} />
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={tuning.streaks}
            onChange={(e) => setTuning((t) => ({ ...t, streaks: e.target.checked }))} />
          Projection streaks (live speed warp)
        </label>
        <Slider label="Streak strength" value={tuning.streakStrength} min={0} max={3} step={0.1}
          onChange={(v) => setTuning((t) => ({ ...t, streakStrength: v }))} />
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={tuning.glitter}
            onChange={(e) => setTuning((t) => ({ ...t, glitter: e.target.checked }))} />
          Glitter along the wake
        </label>
        <Slider label="Glitter density" value={tuning.glitterDensity} min={0} max={4} step={0.1}
          onChange={(v) => setTuning((t) => ({ ...t, glitterDensity: v }))} />
        <Slider label="Constellation line hint" value={tuning.lineHint} min={0} max={0.4} step={0.01}
          onChange={(v) => setTuning((t) => ({ ...t, lineHint: v }))} />
        <Slider label="Red string droop" value={tuning.lineSag} min={0} max={0.25} step={0.01}
          onChange={(v) => setTuning((t) => ({ ...t, lineSag: v }))} />
        <Slider label="Tied star blaze" value={tuning.tiedBlaze} min={0} max={1} step={0.05}
          onChange={(v) => setTuning((t) => ({ ...t, tiedBlaze: v }))} />
        <Slider label="Constellation fullness (percentile)" value={tuning.fullnessTarget} min={0} max={85} step={5}
          onChange={(v) => setTuning((t) => ({ ...t, fullnessTarget: v }))} />
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={tuning.persistent}
            onChange={(e) => setTuning((t) => ({ ...t, persistent: e.target.checked }))} />
          Persistent (keep as art)
        </label>
        {hud && (
          <div className="font-mono text-neutral-500">
            player {hud.playerSeed} · run {hud.runs} · {hud.pieces} pieces
          </div>
        )}
        <div className="flex gap-1">
          <Button onClick={runChain}>Test chain</Button>
          <Button onClick={wipeArt}>Clear art</Button>
        </div>
        <Button onClick={newPlayer}>New player seed</Button>
      </div>

      {/* Help */}
      <div className="absolute bottom-3 left-3 rounded bg-black/70 px-3 py-2 font-mono text-xs text-neutral-400 pointer-events-none">
        WASD move · Shift thruster · hold click / space: butterfly takes the silk to the nearest star (let go before she latches = she drops it) (once latched: hold = elastic, let go = reel → swing; on a finished star wrap 1–3× and let go / click to slingshot) · right-click / R: recall ·
        P pause · . step · T reset · F firework at cursor
      </div>
    </div>
  );
}

// ─── Panel bits ───────────────────────────────────────────────────────────────

function Slider({ label, value, min, max, step, onChange }: {
  label: string; value: number; min: number; max: number; step: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <div className="flex justify-between"><span>{label}</span><span className="font-mono">{value}</span></div>
      <input type="range" className="w-full" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

function Button({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      className="flex-1 rounded border border-neutral-700 bg-neutral-900 px-2 py-1 hover:bg-neutral-800"
      onClick={(e) => { onClick(); e.currentTarget.blur(); }}
    >
      {children}
    </button>
  );
}

// ─── Rendering ────────────────────────────────────────────────────────────────

type Sim = RenderScene & {
  group: string;
  focus: number[];
  mouse: Vec;
  showDebug: boolean;
};

/** Washi + settled art, drawn through the warp layer. */
const bg = createArtLayer();

/** Sky presets: px per world unit — the zoom the shape presets play at. */
const SKY_VIEW_SCALE = 24;

/** Sky presets: the camera eases after the moth, leading along its travel and pulling back past cruise (as the game does). */
function followView(v: View, fx: FxState, moth: Vec, vel: Vec, t: Tuning, dt: number) {
  const zoom = stepCameraLead(fx, vel, t, v.h / SKY_VIEW_SCALE, dt);
  const k = 1 - Math.exp(-dt * CAMERA_FOLLOW);
  v.scale += (SKY_VIEW_SCALE / zoom - v.scale) * (1 - Math.exp(-dt * 3));
  v.cx += (moth.x + fx.lead.x - v.cx) * k;
  v.cy += (moth.y + fx.lead.y - v.cy) * k;
}

function fitView(v: View, stars: SilkStar[]) {
  if (stars.length === 0 || v.w === 0) return;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const s of stars) {
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
  }
  minX -= VIEW_PADDING; maxX += VIEW_PADDING; minY -= VIEW_PADDING; maxY += VIEW_PADDING;
  v.cx = (minX + maxX) / 2;
  v.cy = (minY + maxY) / 2;
  v.scale = Math.min(v.w / (maxX - minX), v.h / (maxY - minY));
}

/** The shared game layers, with the sandbox's debug drawing in between. */
function draw(ctx: CanvasRenderingContext2D, s: Sim) {
  const w = s.world, f = w.flight;
  const v = s.view;
  const { X, Y, R } = toScreen(v);

  // Background art is drawn by the warp layer underneath; without WebGL,
  // draw it straight here
  ctx.clearRect(0, 0, v.w, v.h);
  updateArt(bg, s);
  if (!s.warp && bg.canvas) ctx.drawImage(bg.canvas, 0, 0, v.w, v.h);

  // Grid (5 world units)
  ctx.strokeStyle = "rgba(255,255,255,0.04)";
  ctx.lineWidth = 1;
  const gx0 = Math.floor((v.cx - v.w / 2 / v.scale) / 5) * 5;
  const gy0 = Math.floor((v.cy - v.h / 2 / v.scale) / 5) * 5;
  ctx.beginPath();
  for (let x = gx0; x < v.cx + v.w / 2 / v.scale; x += 5) { ctx.moveTo(X(x), 0); ctx.lineTo(X(x), v.h); }
  for (let y = gy0; y < v.cy + v.h / 2 / v.scale; y += 5) { ctx.moveTo(0, Y(y)); ctx.lineTo(v.w, Y(y)); }
  ctx.stroke();

  const silk = w.silk;

  drawGuides(ctx, s);
  // Gravity wells
  if (s.showDebug && s.tuning.gravityOn && s.tuning.gravity.G > 0) {
    ctx.strokeStyle = "rgba(140,120,255,0.12)";
    ctx.setLineDash([2, 6]);
    for (const st of w.stars) {
      ctx.beginPath(); ctx.arc(X(st.x), Y(st.y), R(s.tuning.gravity.wellRadius), 0, Math.PI * 2); ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  // Star debug rings + labels
  w.stars.forEach((st, i) => {
    if (s.showDebug) {
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = "rgba(120,220,255,0.15)";
      ctx.beginPath(); ctx.arc(X(st.x), Y(st.y), R(st.r + MOTH_RADIUS), 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }

    // Labels: shape presets by letter; sky stars by name, the constellation in play only
    const sky = st as { group?: string; name?: string };
    if (!s.group || sky.group === s.group) {
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.font = "11px monospace";
      const label = s.group ? sky.name ?? "" : st.id;
      ctx.fillText(`${label}·${s.starClass[i] ?? ""}`, X(st.x) + R(st.r) + 4, Y(st.y) - R(st.r) - 2);
    }
  });

  // Tie anchor: rest (orange) and max (red) distance rings
  if (silk.phase === "anchored" && silk.tie) {
    const { x, y } = silk.tie;
    const st = s.tuning.silk;
    ctx.setLineDash([5, 6]);
    ctx.lineWidth = 1;
    if (silk.activeTension === "elastic") {
      ctx.strokeStyle = "rgba(255,170,80,0.3)";
      ctx.beginPath(); ctx.arc(X(x), Y(y), R(st.restLength), 0, Math.PI * 2); ctx.stroke();
    }
    if (silk.activeTension === "reel" && st.reelMinDist > 0) {
      ctx.strokeStyle = "rgba(255,170,80,0.2)";
      ctx.beginPath(); ctx.arc(X(x), Y(y), R(st.reelMinDist), 0, Math.PI * 2); ctx.stroke();
    }
    const tied = w.stars[silk.tie.star];
    if (silk.activeTension === "swing") {
      // The rail the moth is locked to (around the star's centre)
      ctx.setLineDash([]);
      ctx.strokeStyle = "rgba(120,200,255,0.45)";
      ctx.beginPath(); ctx.arc(X(tied.x), Y(tied.y), R(silk.swingRadius), 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([5, 6]);
    }
    if (s.showDebug && st.starBuffer > 0) {
      // Buffer: rails can't lock inside this, pulls stop pushing inward here
      ctx.strokeStyle = "rgba(120,200,255,0.18)";
      ctx.beginPath(); ctx.arc(X(tied.x), Y(tied.y), R(tied.r + st.starBuffer), 0, Math.PI * 2); ctx.stroke();
    }
    if (st.maxLength > 0) {
      ctx.strokeStyle = "rgba(255,80,90,0.35)";
      ctx.beginPath(); ctx.arc(X(x), Y(y), R(st.maxLength), 0, Math.PI * 2); ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.strokeStyle = "rgba(255,200,90,0.95)";
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(X(x), Y(y), 5, 0, Math.PI * 2); ctx.stroke();
  }

  drawStrings(ctx, s);
  drawSilk(ctx, s);

  // Debug: tangent points, pin, arc labels, free span
  if (s.showDebug && silk.phase === "anchored") {
    const dot = (p: Vec, color: string, r = 3) => {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), r, 0, Math.PI * 2); ctx.fill();
    };
    dot(silk.pin, "rgba(255,255,255,0.9)", 3.5);
    for (const wr of silk.wraps) {
      const st = w.stars[wr.star];
      dot(wr.entry, "#5dffa0");
      dot(wr.exit, "#5db8ff");
      ctx.fillStyle = "#ffd08a";
      ctx.font = "11px monospace";
      const deg = ((wr.arc * 180) / Math.PI).toFixed(0);
      ctx.fillText(`${deg}° ${wr.dir > 0 ? "↺" : "↻"}`, X(st.x) - R(st.r) - 8, Y(st.y) + R(st.r) + 14);
    }
  }

  // Coasting prediction
  if (s.showDebug) {
    const pts = predictPath(s);
    ctx.strokeStyle = "rgba(127,255,216,0.35)";
    ctx.setLineDash([4, 5]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(X(pts[0].x), Y(pts[0].y));
    for (const p of pts) ctx.lineTo(X(p.x), Y(p.y));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  drawLiveFireworks(ctx, s);
  drawNodes(ctx, s);
  drawFlames(ctx, s);
  drawStreaks(ctx, s);
  drawSwarm(ctx, s);
  drawSlingshot(ctx, s);
  drawTieProgress(ctx, s, CONSTELLATION_NAMES);
  drawMoth(ctx, s);

  // Force arrows on the moth: silk pull (orange), gravity (violet).
  // Arrows start at the sprite's edge; the faint ring marks full thrust, so an
  // arrow reaching the ring pulls as hard as the moth can thrust.
  if (s.showDebug) {
    const arrow = (ax: number, ay: number, color: string) => {
      const a = Math.hypot(ax, ay);
      if (a < 0.01) return;
      const len = ARROW_BASE + Math.min(1.5, a / s.tuning.accel) * ARROW_SCALE;
      const ux = ax / a, uy = -ay / a;
      const x0 = X(f.moth.x) + ux * ARROW_BASE, y0 = Y(f.moth.y) + uy * ARROW_BASE;
      const x1 = X(f.moth.x) + ux * len, y1 = Y(f.moth.y) + uy * len;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      const ang = Math.atan2(y1 - y0, x1 - x0);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 - 7 * Math.cos(ang - 0.4), y1 - 7 * Math.sin(ang - 0.4));
      ctx.lineTo(x1 - 7 * Math.cos(ang + 0.4), y1 - 7 * Math.sin(ang + 0.4));
      ctx.closePath();
      ctx.fill();
    };
    ctx.strokeStyle = "rgba(127,255,216,0.12)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(X(f.moth.x), Y(f.moth.y), ARROW_BASE + ARROW_SCALE, 0, Math.PI * 2); ctx.stroke();
    const g = gravityNow(s);
    arrow(g.x, g.y, "rgba(180,140,255,0.95)");
    arrow(silk.tension.ax, silk.tension.ay, "rgba(255,170,80,0.9)");
  }
}

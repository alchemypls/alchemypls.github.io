"use client";

/**
 * The game on the real sky, inside the R3F scene.
 *
 * Runs the pure sim (`stepWorld`) on a fixed timestep from `useFrame`, drives
 * the camera, and draws the game with the shared renderer onto canvases
 * stacked over the 3D scene (the camera looks straight down at z = 0, so
 * world → screen is a scale + offset):
 * - `art`: settled fireworks through the warp shader (transparent) — only
 *   used when fireworks are kept (`persistent`) or there's washi;
 * - `overlay`: guides, strings, silk, live fireworks (under the stars);
 * - `flames`: the stars' plasma suns (WebGL, drawn straight onto it);
 * - `top`: butterfly, moth, energy bar, tie progress.
 * The 3D scene keeps the background sky (stars, deep-sky objects, zones).
 *
 * The sim works at `DEFAULT_SKY.unitsPerDegree`; the 3D scene at
 * `GAME_UNITS_PER_DEGREE`, so camera positions are scaled by `K`.
 *
 * When a constellation's chain triggers, the camera pulls back to frame all
 * of it, holds through the fireworks and the red strings, then returns.
 *
 * Homepage mode (game not active): the camera sits over the start
 * constellation, the moth is parked in a corner with the butterfly patrolling
 * it, no input.
 *
 * The moth stays inside the play field (the constellations plus a little
 * room) and the camera never looks past it.
 */

import { useCallback, useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useSurveyStore } from "@/store/surveyStore";
import { useSurveyLog } from "@/store/surveyLog";
import { NEARBY_MS, useCorMenu } from "@/components/shared/lib/corMenu";
import { GameStar } from "../types";
import { DEFAULT_GAME_TUNING, GameTuning } from "../tuning";
import { orbInput } from "./orbInput";
import { touchOnly } from "../cor/scripted";
import { orbCenter, pulse, pulseRadius } from "@/components/shared/lib/projection";
import { prefersReducedMotion } from "@/components/shared/lib/motion";
import { dropoutWing, newDropoutClock, pulseBand, type AvatarProjection } from "../fx/avatarProjection";
import { addPiece, clearArt, loadArt, restoreArt, revealTime, saveArt } from "../sim/run";
import { energyGauge } from "../sim/flight";
import { Bounds, World, createWorld, holdStart, launch, loadSky, recall, spawnAbove, stepWorld } from "../sim/world";
import {
  CONSTELLATION_NAMES, ConstellationFeature, DEFAULT_SKY, GAME_UNITS_PER_DEGREE, Sky, SkyField, buildSky, groupBounds,
} from "../sim/sky";
import { CAMERA_FOLLOW, FxState, createFx, resetFxAt, stepCameraLead, stepFx } from "../render/fx";
import {
  View, createArtLayer, drawFlames, drawGuides, drawLiveFireworks, drawMoth, drawNodes, drawSilk,
  drawSlingshot, drawStreaks, drawStrings, drawSwarm, toScreen, drawTieProgress, renderWarp, updateArt,
} from "../render/skyRender";
import { FlameLayer, createFlameLayer } from "../fx/flameLayer";
import { rebuildOnContextLoss } from "../render/contextRestore";
import { gameDpr } from "../render/pixelRatio";
import { WarpLayer, createWarpLayer } from "../fx/warpLayer";
import { DSOData } from "../universe/space/DSOLayer";
import { CorWatch, STAMP_TIME, askCor, createCorWatch, finaleTalk, leadFinale, offerFinale, stepCor } from "../cor/watch";
import { buildSights } from "../cor/sights";
import { drawScan } from "../fx/scanPing";
import { NearbyThing, drawNearby, drawStamps, nearbyAlpha } from "../fx/nearby";
import { SIGHT_DIM, stepSightLevels } from "../universe/space/sightLevels";
import { BEAM_GONE, BEAM_TIME, Beam, beamRunning, drawBeam, drawBuilt, mothBuilt, startBeam } from "../fx/beam";
import { loadRecording, playCue } from "@/components/shared/lib/sound";
import { RECORDING } from "../song/recording";
import { CodaScene, codaEvents, codaPose, drawEggs, drawRail } from "../finale/coda";
import { buildTour, sceneAt, showPose } from "../finale/tour";
import { useOpening } from "@/components/home/opening/openingStore";
import { SHOW_TEMPO, endExcerpt, excerptTime, pumpSong, setSongSky, songUnlock, startExcerpt, stopSong } from "../song/song";
import { bakesPending } from "../render/bake";

/** DOM canvases over the R3F canvas (bottom to top), and the element that takes the clicks. */
export interface PlayLayers {
  root: HTMLElement | null;
  art: HTMLCanvasElement | null;
  overlay: HTMLCanvasElement | null;
  flames: HTMLCanvasElement | null;
  top: HTMLCanvasElement | null;
}

/** Sim units → 3D scene units. */
const K = GAME_UNITS_PER_DEGREE / DEFAULT_SKY.unitsPerDegree;

const FIXED_DT = 1 / 120;
const MAX_SUBSTEPS = 10;
/** Zoom while playing: px per sim unit (what the sandbox plays at), × devZoom / 25. */
const PLAY_PX_PER_UNIT = 24;
/** Homepage camera height (scene units), over the start constellation. */
const HOME_Z = 15;
/** The scanner's ping, stepped up E minor from B5 as you close in (B, C, D, E, F♯, G). */
const PING_STEPS = [0, 1, 3, 5, 7, 8];
/** The constellation the moth starts at. */
const START_GROUP = "Tri"; // smallest constellation (3 stars) — an easy first tie

/**
 * The live game: no washi — the sky is the background. Fireworks aren't kept
 * as art for now (`persistent` off); stars popped this session are still
 * finished, so they work as slingshots.
 */
const TUNING: GameTuning = { ...DEFAULT_GAME_TUNING, washi: false };
/** Is there ever background art to draw (and warp)? Not in the live game for now. */
const HAS_ART = TUNING.persistent || TUNING.washi;
/** Chain zoom-out: hold this long after the red strings start to show, at most this long overall. */
const SHOWCASE_HOLD = 3;
const SHOWCASE_MAX = 30;

const ART_KEY = "star-survey-art";

/**
 * The feed's projection on the moth and the butterfly this frame (Avatars):
 * from the orb, the rim barely shimmering in the tank and more the farther
 * out they fly, the pulse, and each one's rim dropouts.
 */
/** Size the overlay canvases (and the warp) for the view at pixel ratio `dpr`. */
function fitCanvases(
  g: { view: View; warp: WarpLayer | null; dpr: number },
  layers: PlayLayers, dpr: number,
) {
  g.dpr = dpr;
  for (const c of [layers.overlay, layers.top]) {
    if (!c) continue;
    c.width = Math.round(g.view.w * dpr);
    c.height = Math.round(g.view.h * dpr);
  }
  g.warp?.resize(g.view.w, g.view.h, dpr);
}

function avatarProjection(
  g: { view: { cx: number; cy: number; scale: number; w: number; h: number }; mothDrop: ReturnType<typeof newDropoutClock>; bflyDrop: ReturnType<typeof newDropoutClock> },
  moth: { x: number; y: number }, bfly: { x: number; y: number }, playing: boolean, rush = 0,
): { moth: AvatarProjection; bfly: AvatarProjection; line: AvatarProjection } {
  const o = orbCenter(), v = g.view, now = performance.now();
  const time = now / 1000, still = prefersReducedMotion(), pulseR = pulseRadius(now);
  const span = Math.hypot(v.w, v.h) || 1;
  const at = (p: { x: number; y: number }) => {
    const sx = (p.x - v.cx) * v.scale + v.w / 2, sy = -(p.y - v.cy) * v.scale + v.h / 2;
    return 0.5 + 2 * Math.min(1, Math.hypot(sx - o.x, sy - o.y) / span); // 0.5 → 2.5 px
  };
  const base = { ox: o.x, oy: o.y, pulseR, time, still };
  return {
    // Past cruise the moth's rim strains too (+ up to 2.5 px at full rush)
    moth: { ...base, amp: playing ? at(moth) + 2.5 * rush * rush : 0.25, ...dropoutWing(g.mothDrop, time, still) },
    bfly: { ...base, amp: at(bfly), ...dropoutWing(g.bflyDrop, time, still) },
    line: { ...base, amp: 0, drop: -1, dropA: 1, dropDx: 0, crack: null },
  };
}

/** The red strings during the finale's tour (0–1), and how fast they go there and back (time constant, s). */
const STRINGS_ON_SHOW = 0.15, STRINGS_FADE = 0.6;

/** How long after her offer a click of her arc (or C) takes it up instead of asking her (ms). */
const OFFER_MS = 15000;

/** The finale's lead-in: C.O.R says her line, and this long after (s) she and the moth jump to its start. */
const LEAD_SAY = 2.6;
/** Her finale offer is up: a click of her arc (or C) takes it. */
const offerUp = (g: { finaleOfferAt: number }) =>
  g.finaleOfferAt > 0 && performance.now() - g.finaleOfferAt < OFFER_MS && !useSurveyLog.getState().finaleAt;

/** C / Hint: while her finale offer is up, take it; otherwise ask her the usual way. */
function askOrAccept(g: { cor: CorWatch | null; finaleOfferAt: number; finaleWanted: boolean }) {
  if (offerUp(g)) g.finaleWanted = true;
  else if (g.cor) askCor(g.cor);
}

export default function SkyPlay({ nodes, features, dsos = [], field, layers, onReady }: {
  nodes: GameStar[];
  features: ConstellationFeature[];
  /** Deep-sky objects, for C.O.R to remark on. */
  dsos?: DSOData[];
  /** The play field (degrees, see `skyField`). */
  field: SkyField;
  layers: PlayLayers;
  /** Called once the game is loaded and has drawn its first frames. */
  onReady?: () => void;
}) {
  const { camera, size, scene } = useThree();
  const sky = useMemo(() => (nodes.length ? buildSky(nodes, features) : null), [nodes, features]);
  const starClass = useMemo(() => sky?.stars.map((s) => s.cls) ?? [], [sky]);
  /** Middle of the start constellation (sim units) — the homepage looks here. */
  const home = useMemo(() => {
    if (!sky) return { x: 0, y: 0 };
    const ss = (sky.groups.get(START_GROUP) ?? [...sky.groups.values()][0]).map((i) => sky.stars[i]);
    return { x: ss.reduce((a, s) => a + s.x, 0) / ss.length, y: ss.reduce((a, s) => a + s.y, 0) / ss.length };
  }, [sky]);
  /** The play field in sim units: the moth bounces off its edges. */
  const bounds = useMemo<Bounds>(() => {
    const u = DEFAULT_SKY.unitsPerDegree;
    return {
      cx: (field.x0 + field.x1) / 2 * u, cy: (field.y0 + field.y1) / 2 * u,
      hw: (field.x1 - field.x0) / 2 * u, hh: (field.y1 - field.y0) / 2 * u,
    };
  }, [field]);
  const readyFrames = useRef(0);
  /** Nebulae, galaxies and clusters C.O.R can point out. */
  const sights = useMemo(() => buildSights(dsos), [dsos]);
  const sightIds = useMemo(() => new Set(sights.map((s) => s.id)), [sights]);

  const game = useRef({
    world: createWorld(TUNING) as World,
    fx: createFx() as FxState,
    view: { scale: PLAY_PX_PER_UNIT, cx: 0, cy: 0, w: 0, h: 0 } as View,
    art: createArtLayer(),
    flames: null as FlameLayer | null,
    warp: null as WarpLayer | null,
    /** The pixel ratio the overlay canvases are sized for. */
    dpr: 0,
    ready: false,
    /** The sky currently loaded into the world. */
    sky: null as Sky | null,
    acc: 0,
    keys: new Set<string>(),
    /** Constellation the camera is framing after its chain triggered (and since when). */
    showcase: null as { group: string; since: number } | null,
    holdPointer: -1,
    mouseHeld: false,
    /** The moth's swim in his tank (the orb stick's disc) on the site: the current target, px from the disc's centre. */
    tank: { dx: 0, dy: 0, next: 0 },
    /** Rim dropouts on the moth and the butterfly (Avatars). */
    mothDrop: newDropoutClock(0),
    bflyDrop: newDropoutClock(0),
    /** The silk held by a tap on the orb stick (until the next tap). */
    stickHold: false,
    /** Where play resumes: the start constellation, then wherever the player left off. */
    resumeAt: null as { x: number; y: number } | null,
    wasPlaying: false,
    /** The moth beaming between the sky and his tank (launch / disengage). */
    beam: null as Beam | null,
    /** Has the moth arrived? On the site he beams into his tank once the Opening's orb has settled (owner, 2026-12-09). */
    mothIn: false,
    /** C.O.R's own jump (the finale's: out, and in at the far end). */
    corBeam: null as Beam | null,
    /**
     * The finale's jumps: "say" her lead-in, then "gone" (both burst into
     * bits), the show starts and they "arrive" (built at its start); at its
     * end "exit" (bits again) and "arrive" back where the player was.
     */
    lead: null as { stage: "say" | "gone" | "arrive" | "exit"; at: number; then?: "begin" | "end" } | null,
    /** Their exchange, once they're built: at this time (s, performance clock), which one. */
    talk: null as { at: number; which: "begin" | "end" } | null,
    /** Where the moth was when the finale started: he comes back here after it. */
    showFrom: null as { x: number; y: number } | null,
    /** The camera jumps (no easing) to the moth next frame. */
    camCut: false,
    /** Where the site's sky sits: the start constellation, then wherever play was left (no swing back). */
    homeAt: null as { x: number; y: number } | null,
    /** Sound bookkeeping: the scanner ping's phase, scanning or not, the last log flash heard. */
    pingPh: 0,
    scanning: false,
    loggedHeard: -1,
    /** Constellations charted whose song stretch waits for their last firework. */
    pendingCharts: new Set<string>(),
    /**
     * The finale, C.O.R's reward once the Index is complete (dev: __tour()):
     * the show. C.O.R and the moth lead through its scenes (the tour round the
     * sky, then the coda carrying straight on from it; a scene that doesn't
     * follow on is cut to). `last`: the recording time already handled; `cur`: the
     * scene on screen (-1 before the first).
     */
    show: null as { scenes: CodaScene[]; last: number; cur: number } | null,
    /** The red strings' level (0–1): down to STRINGS_ON_SHOW while the tour plays, back up after (owner, 2026-12-07). */
    strings: 1,
    /** Is the Index complete? (checked when the log changes) */
    indexDone: false,
    /** When C.O.R offered the finale this session (performance.now() ms): 0 not yet, −1 taken up. */
    finaleOfferAt: 0,
    /** The player asked for the finale (her menu, or ?/C while her offer is up); the frame starts it. */
    finaleWanted: false,
    /** Dev (__tour()): the finale even with the Index not complete. */
    finaleAnyway: false,
    /** C.O.R, the buddy on the butterfly. */
    cor: null as CorWatch | null,
  });


  // Is the Index complete? Every constellation, star and sight in the log
  useEffect(() => {
    if (!sky) return;
    const check = () => {
      const l = useSurveyLog.getState();
      game.current.indexDone = [...sky.groups.keys()].every((k) => l.constellations[k])
        && sky.stars.every((s) => l.stars[String(s.gameId)]) && sights.every((o) => l.sights[o.id]);
      useCorMenu.getState().setFinaleReady(game.current.indexDone);
    };
    check();
    return useSurveyLog.subscribe(check);
  }, [sky, sights]);

  /** Start the show: the whole recording, every scene of the tour. */
  const startShow = useCallback(() => {
    const g = game.current;
    if (!sky) return;
    const scenes = buildTour(sky, bounds);
    recall(g.world, TUNING, true);
    g.keys.clear(); g.mouseHeld = false; g.stickHold = false;
    startExcerpt(scenes[0].start);
    g.show = { scenes, last: scenes[0].start, cur: -1 };
  }, [sky, bounds]);

  // Dev: poke at the live game from the console (window.__sky, window.__survey; __tour() plays the show)
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    // __tour() goes the way the player does (her lead-in, the jumps), without needing the Index complete
    const tour = () => { game.current.finaleWanted = true; game.current.finaleAnyway = true; };
    Object.assign(window, { __sky: game.current, __survey: useSurveyStore, __scene: scene, __tour: tour });
  }, [scene]);

  // Load the sky + this player's art
  useEffect(() => {
    // Once per sky: effects can re-run without the sky changing (e.g. when
    // something in the scene suspends and React reconnects them)
    const g = game.current;
    if (!sky || g.sky === sky) return;
    g.sky = sky;
    const start = sky.groups.get(START_GROUP) ?? [...sky.groups.values()][0];
    // Start in the middle of the start constellation (all of a small one on
    // screen), unless a star sits there — then just below it
    const ss = start.map((i) => sky.stars[i]);
    const clear = sky.stars.every((s) => Math.hypot(s.x - home.x, s.y - home.y) > s.r + 3);
    const spawn = clear ? { ...home } : spawnAbove(ss);
    loadSky(g.world, sky.stars, sky.lines, TUNING, spawn);
    g.resumeAt = spawn;
    // Keep the player's seed; their kept pieces only while art is on
    const art = loadArt(ART_KEY);
    restoreArt(g.world.run, TUNING.persistent ? art : { ...art, pieces: [] });
    // Constellations charted in earlier visits come back lit (the survey log),
    // and count in the HUD's progress
    const charted = Object.keys(useSurveyLog.getState().constellations).filter((k) => sky.groups.has(k));
    g.world.run.charted = new Set(charted);
    for (const k of charted) for (const i of sky.groups.get(k) ?? []) useSurveyStore.getState().addScannedNode(sky.stars[i].gameId);
    // The song: each star's constellation (its chain's phrase), and unlocks from before it existed
    setSongSky(new Map([...sky.groups].flatMap(([group, idx]) => idx.map((i) => [String(sky.stars[i].gameId), { group, size: idx.length }] as const))));
    {
      const log = useSurveyLog.getState();
      const keys: string[] = [];
      const byDate = (a: [string, { at: string | null }], b: [string, { at: string | null }]) => (a[1].at ?? "").localeCompare(b[1].at ?? "");
      for (const [k] of Object.entries(log.constellations).filter(([k]) => sky.groups.has(k)).sort(byDate)) {
        for (const i of sky.groups.get(k) ?? []) keys.push(`p:${sky.stars[i].gameId}`);
        keys.push(`c:${k}`);
      }
      for (const [k] of Object.entries(log.sights).filter(([k]) => sightIds.has(k)).sort(byDate)) keys.push(`o:${k}`);
      log.seedSong(keys);
    }
    resetFxAt(g.fx, g.world.flight.moth);
    // Straight to the homepage view, so nothing swings into place on load
    camera.position.set(home.x * K, home.y * K, HOME_Z);
    camera.lookAt(home.x * K, home.y * K, 0);
    g.ready = true;
  }, [sky, home, camera, sights, sightIds]);

  // WebGL helpers on their own canvases (no warp context unless there's art to bend)
  useEffect(() => {
    const g = game.current;
    g.flames = layers.flames ? createFlameLayer(layers.flames) : null;
    g.warp = HAS_ART && layers.art ? createWarpLayer(layers.art, { transparent: true }) : null;
    // A lost context (GPU reset): the 2D flames stand in until it's back, then build it again
    const offFlames = layers.flames
      ? rebuildOnContextLoss(layers.flames, () => { g.flames = null; }, () => { g.flames = createFlameLayer(layers.flames); })
      : () => {};
    const offWarp = HAS_ART && layers.art
      ? rebuildOnContextLoss(layers.art, () => { g.warp = null; }, () => { g.warp = createWarpLayer(layers.art!, { transparent: true }); })
      : () => {};
    return () => {
      offFlames(); offWarp();
      g.flames?.dispose(); g.flames = null;
      g.warp?.dispose(); g.warp = null;
    };
  }, [layers]);

  // Overlay canvases follow the R3F canvas size (and the pixel ratio: the
  // frame re-fits them when it changes alone — browser zoom, another
  // monitor, DevTools' device mode — or the game draws scaled off-centre)
  useEffect(() => {
    const g = game.current;
    g.view.w = size.width;
    g.view.h = size.height;
    fitCanvases(g, layers, gameDpr());
  }, [size, layers]);

  // Input (game mode only): WASD / arrows, Shift thruster, hold click or
  // space for the silk (let go / click again to slingshot), right-click / R recall
  useEffect(() => {
    const g = game.current;
    const active = () => useSurveyStore.getState().isGameActive;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!active() || !g.ready || g.show) return; // the show flies itself
      const k = e.key.toLowerCase();
      g.keys.add(k);
      if (k === " ") {
        e.preventDefault();
        if (!e.repeat) holdStart(g.world, TUNING);
      }
      if (k === "r") recall(g.world, TUNING);
      if (k === "c" && !e.repeat && g.cor) askOrAccept(g);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      g.keys.delete(k);
      if (k === " " && g.ready && !g.show) launch(g.world, TUNING, true); // letting go slingshots
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!active() || !g.ready || g.show) return;
      // Touch-only: the sky isn't a button (the Silk button latches; the right half steers)
      if (e.pointerType === "touch" && touchOnly()) return;
      if (e.button === 0) {
        if (holdStart(g.world, TUNING) === "release") {
          // Capture so only this pointer's release ends the hold
          try { (e.target as Element).setPointerCapture(e.pointerId); } catch { /* not capturable */ }
          g.mouseHeld = true;
          g.holdPointer = e.pointerId;
        }
      }
      if (e.button === 2) recall(g.world, TUNING);
    };
    const endHold = (e: PointerEvent) => {
      if (e.pointerId !== g.holdPointer) return;
      const was = g.mouseHeld;
      g.mouseHeld = false;
      g.holdPointer = -1;
      if (was && g.ready && !g.show) launch(g.world, TUNING, true);
    };
    const onContextMenu = (e: Event) => { if (active()) e.preventDefault(); };
    const onBlur = () => { g.keys.clear(); g.mouseHeld = false; g.holdPointer = -1; };
    const root = layers.root;
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("pointerup", endHold);
    window.addEventListener("pointercancel", endHold);
    window.addEventListener("blur", onBlur);
    root?.addEventListener("pointerdown", onPointerDown);
    root?.addEventListener("contextmenu", onContextMenu);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("pointerup", endHold);
      window.removeEventListener("pointercancel", endHold);
      window.removeEventListener("blur", onBlur);
      root?.removeEventListener("pointerdown", onPointerDown);
      root?.removeEventListener("contextmenu", onContextMenu);
    };
  }, [layers]);

  // Progress reset from the HUD (a dev tool) clears the player's art and the
  // survey log too, so charted constellations don't come back on reload
  // The finale from her menu: any time once the Index is complete
  useEffect(() => useCorMenu.subscribe((state, prev) => {
    if (state.finaleAsks !== prev.finaleAsks) game.current.finaleWanted = true;
  }), []);

  useEffect(() => useSurveyStore.subscribe((state, prev) => {
    const g = game.current;
    if (state.scannedNodeIds.length === 0 && prev.scannedNodeIds.length > 0) {
      clearArt(g.world.run);
      useSurveyLog.getState().reset();
      stopSong();
      g.show = null;
      g.world.run.knotAt.clear();
      recall(g.world, TUNING, true);
    }
  }), []);

  useFrame((state, delta) => {
    const g = game.current;
    if (!g.ready || !sky) return;
    const store = useSurveyStore.getState();
    const playing = store.isGameActive;
    const w = g.world, f = w.flight;
    const cam = state.camera as THREE.PerspectiveCamera;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));

    // ── The orb stick: its presses (button 1 ties the silk, again lets go;
    // button 2, from her menu now, recalls; the side asks C.O.R) ────────
    const presses = orbInput.presses.splice(0);
    if (!playing || g.show) g.stickHold = false; // the show flies itself: presses do nothing
    else for (const p of presses) {
      if (p === "button1") {
        if (g.stickHold) { g.stickHold = false; launch(g.world, TUNING, true); }
        else if (holdStart(g.world, TUNING) === "release") g.stickHold = true;
      } else if (p === "silkDown") {
        // The touch layout's Silk button (owner, 2026-12-11): held like the
        // mouse. Press: latch (or launch if wound up); let go: the slingshot
        if (!g.stickHold && holdStart(g.world, TUNING) === "release") g.stickHold = true;
      } else if (p === "silkUp") {
        if (g.stickHold) { g.stickHold = false; launch(g.world, TUNING, true); }
      } else if (p === "button2") {
        // With the Index open, button 2 closes it rather than recalling
        if (useCorMenu.getState().indexOpen) useCorMenu.getState().setIndexOpen(false);
        else { g.stickHold = false; recall(g.world, TUNING); }
      }
      else if (p === "ask" && g.cor) askOrAccept(g);
      // A click of C.O.R's arc: the silk lets go of the stars and comes back
      // (owner: "disengage" from the tying, not from the game), unless her
      // finale offer is up (then it takes it)
      else if (p === "side") {
        if (offerUp(g)) g.finaleWanted = true;
        else { g.stickHold = false; recall(g.world, TUNING); }
      }
    }

    // ── Sim, fixed steps ──────────────────────────────────────────────────
    let ix = 0, iy = 0;
    const analog = playing && (orbInput.x !== 0 || orbInput.y !== 0);
    if (analog) {
      // The stick is analog (screen y is down)
      ix = orbInput.x;
      iy = -orbInput.y;
    } else if (playing) {
      if (g.keys.has("w") || g.keys.has("arrowup")) iy += 1;
      if (g.keys.has("s") || g.keys.has("arrowdown")) iy -= 1;
      if (g.keys.has("a") || g.keys.has("arrowleft")) ix -= 1;
      if (g.keys.has("d") || g.keys.has("arrowright")) ix += 1;
      const il = Math.hypot(ix, iy);
      if (il > 0) { ix /= il; iy /= il; }
    }
    const input = {
      ix, iy,
      boost: playing && (g.keys.has("shift") || orbInput.boost),
      analog,
      // Fire and forget (owner, 2026-12-11): once sent, she carries the silk
      // out and latches whether or not the press is still held (letting go
      // used to drop it); C.O.R's tap still calls her back
      hold: playing && (g.mouseHeld || g.stickHold || g.keys.has(" ") || w.silk.phase === "fetch" || w.silk.phase === "flying"),
    };
    // The coda: C.O.R and the moth fly the script, not the stick. Its clock is
    // the recording's; each substep below gets its share of this frame's time
    const coda = playing ? g.show : null;
    const codaT = coda ? excerptTime() : null;
    if (coda) { input.ix = 0; input.iy = 0; input.boost = false; input.hold = false; }
    const codaSteps = Math.min(MAX_SUBSTEPS, Math.floor((g.acc + Math.min(0.1, delta)) / FIXED_DT));
    const codaPlay = (size.height / 2) / PLAY_PX_PER_UNIT;
    // The site: the moth lives in his tank, the orb stick's disc (Orb: docked),
    // swimming about at random; he doesn't follow the stick
    const orbAt = orbCenter();
    const discR = orbAt.r * 0.4; // the stick disc is 40% of the orb across
    const nowS = performance.now() / 1000;
    if (nowS > g.tank.next) {
      const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * discR * 0.4;
      g.tank = { dx: Math.cos(a) * rr, dy: Math.sin(a) * rr, next: nowS + 1.5 + Math.random() * 2.5 };
    }
    const vw = g.view;
    const park = vw.scale > 0
      ? { x: vw.cx + (orbAt.x + g.tank.dx - vw.w / 2) / vw.scale, y: vw.cy - (orbAt.y + g.tank.dy - vw.h / 2) / vw.scale }
      : { x: home.x, y: home.y };

    // The homepage parks the moth, so launching puts it back where play is:
    // the start constellation the first time, after that where it left off.
    // Either way he goes as code: bursts into bits that fly to where he's
    // going, and digitizes there (fx/beam)
    if (playing !== g.wasPlaying) {
      const from = toScreen(vw);
      g.beam = startBeam(playing ? "out" : "home", from.X(f.moth.x), from.Y(f.moth.y), nowS, prefersReducedMotion());
      playCue(playing ? "beam.out" : "beam.home");
      playCue("beam.built", { delay: BEAM_TIME });
      if (playing && g.resumeAt) {
        f.moth = { ...g.resumeAt };
        f.vel = { x: 0, y: 0 };
        w.silk.butterfly = { ...g.resumeAt };
        resetFxAt(g.fx, g.resumeAt);
      } else if (!playing) {
        g.resumeAt = { ...f.moth };
        // He goes home without his silk: whatever it held (a sling, a tie
        // under way) lets go, or it would trail from the stars to the tank
        g.stickHold = false;
        recall(w, TUNING);
        // The site's sky stays where you were: the camera only pulls back
        g.homeAt = { x: cam.position.x / K, y: cam.position.y / K };
        pulse(); // recall: the field comes up with a pulse as he beams into his tank
      }
      g.wasPlaying = playing;
    }
    // The site's first sight: no moth until the orb has docked and settled, then he beams into his tank
    if (playing) g.mothIn = true;
    else if (!g.mothIn && useOpening.getState().settled && vw.scale > 0) {
      g.mothIn = true;
      f.moth = { ...park };
      f.vel = { x: 0, y: 0 };
      resetFxAt(g.fx, park);
      g.beam = startBeam("in", 0, 0, nowS, prefersReducedMotion());
      playCue("beam.built", { delay: BEAM_TIME });
    }
    // Still arriving on launch (or a finale jump): he takes the stick once he's whole
    if (playing && (g.lead || ((g.beam?.kind === "out" || g.beam?.kind === "in") && mothBuilt(g.beam, nowS) < 1))) {
      input.ix = 0; input.iy = 0; input.boost = false; input.hold = false;
      f.vel = { x: 0, y: 0 };
    }

    g.acc += Math.min(0.1, delta);
    let n = 0;
    while (g.acc >= FIXED_DT && n < MAX_SUBSTEPS) {
      // The field's edges hold the moth only in play (his tank can sit past them)
      stepWorld(w, input, TUNING, FIXED_DT, playing ? bounds : undefined);
      if (coda && codaT !== null) {
        // A substep is FIXED_DT of real time, SHOW_TEMPO × that of the recording's
        const dtR = FIXED_DT * SHOW_TEMPO;
        const t = codaT - (codaSteps - 1 - n) * dtR;
        const sc = coda.scenes[sceneAt(coda.scenes, t)];
        const p = codaPose(sc, t, codaPlay), q = codaPose(sc, t - dtR, codaPlay);
        f.vel = { x: (p.moth.x - q.moth.x) / FIXED_DT, y: (p.moth.y - q.moth.y) / FIXED_DT };
        f.moth = { ...p.moth };
        w.silk.butterfly = { ...p.cor };
      }
      if (!playing && vw.scale > 0 && Math.hypot(park.x - f.moth.x, park.y - f.moth.y) * vw.scale > Math.max(24, discR * 4)) {
        // Away from his tank (the first sight of the site, back from play):
        // he beams in (Opening: recall)
        f.moth = { ...park };
      }
      if (!playing) {
        const k = 1 - Math.exp(-FIXED_DT * 2.4);
        f.moth.x += (park.x - f.moth.x) * k;
        f.moth.y += (park.y - f.moth.y) * k;
        f.vel.x = 0; f.vel.y = 0;
      }
      stepFx(g.fx, w, input.ix !== 0 || input.iy !== 0, TUNING, FIXED_DT, PLAY_PX_PER_UNIT); // sprites are sized at the default zoom
      g.acc -= FIXED_DT;
      n++;
    }
    if (n === MAX_SUBSTEPS) g.acc = 0;

    // ── What happened → C.O.R, and the survey store ─────────────────────
    g.cor ??= createCorWatch();
    stepCor(g.cor, w, sky, w.out, Math.min(0.1, delta), {
      playing, view: g.view, sights, latchRange: TUNING.silk.latchRange,
      // The finale: their exchange before the music, then she's quiet (she's playing the song); the jumps: no remarks
      silent: !!g.show && (excerptTime() ?? 0) >= 0,
      scriptOnly: !!g.show || (!!g.lead && g.lead.stage !== "say"),
      inputActive: input.ix !== 0 || input.iy !== 0 || input.boost || input.hold,
    });
    if (w.out.length) {
      for (const note of w.out) {
        if (typeof note === "string") {
          if (note.startsWith("SLINGSHOT")) playCue("sling.launch");
          continue;
        }
        if (note.type === "complete" && note.group) { g.showcase = { group: note.group, since: w.time }; g.pendingCharts.add(note.group); }
        if (note.type === "pop") {
          const st = sky.stars[note.star];
          if (st) { store.addScannedNode(st.gameId); songUnlock(`p:${st.gameId}`); }
        }
        if (note.type === "knot") playCue("silk.knot");
        if (note.type === "land") playCue("silk.land");
        if (note.type === "miss") playCue("silk.miss");
        if (note.type === "recall") playCue("silk.recall");
        // Not in the show: the moth flies a script there, through the stars on purpose
        if (note.type === "slam" && !g.show) playCue("slam", { gain: Math.min(1.5, note.speed / 12) });
      }
      w.out = [];
    }
    // A charted constellation's stretch of the song plays once its last firework has gone up
    for (const grp of g.pendingCharts) {
      if ((sky.groups.get(grp) ?? []).every((i) => w.run.popAt.has(i))) { songUnlock(`c:${grp}`); g.pendingCharts.delete(grp); }
    }
    // The Index complete: C.O.R offers her reward, the finale (each session until it's been played
    // to its end). The recording starts loading now, so accepting doesn't wait on it.
    if (playing && g.indexDone && !g.show && g.finaleOfferAt === 0 && g.cor && !useSurveyLog.getState().finaleAt) {
      g.finaleOfferAt = performance.now();
      offerFinale(g.cor);
      void loadRecording(RECORDING.show.url);
    }
    // Accepted (or replayed from her menu): she plays the whole song with every firework
    if (g.finaleWanted) {
      g.finaleWanted = false;
      const may = g.indexDone || g.finaleAnyway;
      g.finaleAnyway = false;
      if (playing && may && !g.show && !g.lead) {
        g.finaleOfferAt = -1;
        // She says her lead-in first; the jump and the show follow (below)
        g.showFrom = { ...f.moth };
        g.lead = { stage: "say", at: nowS };
        if (g.cor) leadFinale(g.cor);
      }
    }
    // The finale's jumps: both burst into bits where they are, and build again where they're going
    const jumpOut = () => {
      const ts = toScreen(vw), b = w.silk.butterfly, still = prefersReducedMotion();
      g.beam = startBeam("gone", ts.X(f.moth.x), ts.Y(f.moth.y), nowS, still);
      g.corBeam = startBeam("gone", ts.X(b.x), ts.Y(b.y), nowS, still);
      playCue("beam.home");
    };
    if (g.show) {
      const c = g.show, t = excerptTime();
      const ended = t !== null && t > c.scenes[c.scenes.length - 1].end;
      // Spent only once it has played to its end: leaving early, she offers it again next time
      if (ended && playing && !useSurveyLog.getState().finaleAt) useSurveyLog.getState().setFinale();
      if (t === null || !playing || ended) {
        if (!playing) stopSong(); else endExcerpt();
        g.show = null;
        // Over: they jump back to where the player was
        if (playing) { jumpOut(); g.lead = { stage: "exit", at: nowS }; }
      } else if (t > c.last) {
        // Its fireworks play and fade: they aren't kept in the player's art
        const once = { ...TUNING, persistent: false };
        // Each scene's hatches in its own time (a cut leaves the last one's behind)
        const events = c.scenes.flatMap((sc) => { const a = Math.max(c.last, sc.start), b = Math.min(t, sc.end); return b > a ? codaEvents(sc, a, b) : []; });
        for (const e of events) {
          const seed = Math.floor(Math.random() * 2 ** 31), rotation = Math.random() * Math.PI * 2;
          if (e.kind === "top") {
            for (const st of e.stars) addPiece(w.run, { seed: Math.floor(Math.random() * 2 ** 31), x: st.x, y: st.y, size: TUNING.fireworkSize * e.starSize, rotation: Math.random() * 7 }, once);
            addPiece(w.run, { seed, x: e.center.x, y: e.center.y, size: TUNING.fireworkSize * e.size, rotation }, once);
          } else addPiece(w.run, { seed, x: e.x, y: e.y, size: TUNING.fireworkSize * e.size, rotation }, once);
        }
        c.last = t;
      }
    }
    if (g.lead && !playing) g.lead = null;
    if (g.lead) {
      const L = g.lead, el = nowS - L.at;
      if (L.stage === "say" && el >= LEAD_SAY) {
        jumpOut();
        g.lead = { stage: "gone", at: nowS };
      } else if (L.stage === "gone" && el >= BEAM_GONE) {
        // Gone: the show puts them at its start (next frame's steps), and they build there
        startShow();
        g.lead = { stage: "arrive", at: nowS, then: "begin" };
      } else if (L.stage === "exit" && el >= BEAM_GONE) {
        const back = g.showFrom ?? { ...f.moth };
        f.moth = { ...back };
        f.vel = { x: 0, y: 0 };
        w.silk.butterfly = { x: back.x + 1.5, y: back.y + 1 };
        resetFxAt(g.fx, back);
        g.camCut = true;
        g.lead = { stage: "arrive", at: nowS, then: "end" };
      } else if (L.stage === "arrive") {
        const still = prefersReducedMotion();
        g.beam = startBeam("in", 0, 0, nowS, still);
        g.corBeam = startBeam("in", 0, 0, nowS, still);
        playCue("beam.out");
        playCue("beam.built", { delay: BEAM_TIME });
        // Once they're whole: their exchange (owner, 2026-12-09)
        if (L.then) g.talk = { at: nowS + BEAM_TIME * 0.9, which: L.then };
        g.lead = null;
      }
    }
    if (g.talk && !playing) g.talk = null;
    if (g.talk && nowS >= g.talk.at && g.cor) {
      finaleTalk(g.cor, g.talk.which);
      g.talk = null;
    }
    pumpSong();
    orbInput.gauge = energyGauge(f, TUNING, w.time); // the touch layout's orb shows it
    // The page's UI stands back while the show's on (GameHUD, the orb)
    const showing = !!g.show;
    if (useSurveyStore.getState().showtime !== showing) useSurveyStore.getState().setShowtime(showing);
    // The scanner's sounds: a ping with each ring (quicker and higher closer in), the scan, the log
    if (playing && g.cor && !g.show) {
      const sc = g.cor.scan;
      if (sc.target && sc.progress <= 0) {
        const ph = (g.cor.time / (2.4 - 1.6 * sc.near)) % 1;
        if (ph < g.pingPh) playCue("scan.ping", { semi: PING_STEPS[Math.round(sc.near * 5)], gain: 0.5 + sc.near });
        g.pingPh = ph;
      }
      const scanning = sc.progress > 0;
      if (scanning && !g.scanning) playCue("scan.start");
      g.scanning = scanning;
      // A star's log chimes; a sight plays its stretch of the song instead
      if (sc.logged && sc.logged.time !== g.loggedHeard) { g.loggedHeard = sc.logged.time; if (sc.logged.kind === "star") playCue("scan.logged"); }
    }
    if (w.run.artDirty) { saveArt(ART_KEY, w.run.art); w.run.artDirty = false; }

    // Boundary of the constellation being tied (only while she's latched)
    const active = w.silk.phase === "anchored" || w.silk.phase === "firing" ? w.silk.group : null;
    if (store.activeConstellation !== active) store.setActiveConstellation(active);

    // Sights not yet in the survey log are drawn dim in play (Index step 2)
    const logged = useSurveyLog.getState().sights;
    stepSightLevels((id) => (playing && sightIds.has(id) && !logged[id] ? SIGHT_DIM : 1), delta);

    // ── Camera ────────────────────────────────────────────────────────────
    const ease = (rate: number) => 1 - Math.exp(-Math.min(0.1, delta) * rate);
    // Chain triggered: frame the whole constellation until its strings have shown
    const show = g.showcase;
    if (show) {
      const at = revealTime(w.run, show.group);
      if ((at !== null && w.time > at + SHOWCASE_HOLD) || w.time - show.since > SHOWCASE_MAX) g.showcase = null;
    }
    if (playing && g.show) {
      // The show: on the string a little behind C.O.R and the moth (still at the
      // opening till the first notes); the coda pulls back over its run and ring
      const sh = g.show, t = excerptTime() ?? sh.scenes[0].start, k = sceneAt(sh.scenes, t);
      const v = showPose(sh.scenes, t, (size.height / 2) / PLAY_PX_PER_UNIT);
      // A new scene: cut straight to it (and their trails don't streak
      // across the sky), unless it carries straight on from the last
      const cut = k !== sh.cur && !(sh.cur >= 0 && sh.scenes[k].follows);
      if (k !== sh.cur) sh.cur = k;
      if (cut) resetFxAt(g.fx, f.moth);
      cam.position.x += (v.look.x * K - cam.position.x) * (cut ? 1 : ease(6));
      cam.position.y += (v.look.y * K - cam.position.y) * (cut ? 1 : ease(6));
      cam.position.z += ((v.half * K) / tanHalf - cam.position.z) * (cut ? 1 : ease(4));
    } else if (playing && g.showcase) {
      const b = groupBounds(sky, g.showcase.group);
      const aspect = size.width / Math.max(1, size.height);
      const halfH = Math.max((b.maxY - b.minY) / 2, (b.maxX - b.minX) / 2 / aspect) * K * 1.25 + 2;
      cam.position.x += ((b.minX + b.maxX) / 2 * K - cam.position.x) * ease(2);
      cam.position.y += ((b.minY + b.maxY) / 2 * K - cam.position.y) * ease(2);
      cam.position.z += (halfH / tanHalf - cam.position.z) * ease(2);
    } else if (playing) {
      // Height that gives PLAY_PX_PER_UNIT on screen (scaled by the HUD zoom),
      // pulled back a little past cruise; the view leads along your velocity
      const z0 = (size.height / 2) / (PLAY_PX_PER_UNIT / K * tanHalf) * (store.devZoom / 25);
      const zoom = stepCameraLead(g.fx, f.vel, TUNING, 2 * tanHalf * z0 / K, delta);
      const z = z0 * zoom;
      // Back from the finale: straight there (the jump), not a swoop across the sky
      const cut = g.camCut;
      g.camCut = false;
      cam.position.x += ((f.moth.x + g.fx.lead.x) * K - cam.position.x) * (cut ? 1 : ease(CAMERA_FOLLOW));
      cam.position.y += ((f.moth.y + g.fx.lead.y) * K - cam.position.y) * (cut ? 1 : ease(CAMERA_FOLLOW));
      cam.position.z += (z - cam.position.z) * (cut ? 1 : ease(3));
    } else {
      const at = g.homeAt ?? home;
      cam.position.x += (at.x * K - cam.position.x) * ease(1.8);
      cam.position.y += (at.y * K - cam.position.y) * ease(1.8);
      cam.position.z += (HOME_Z - cam.position.z) * ease(3);
    }
    // Never look past the play field (centred on it once it's all in view)
    {
      const halfH = tanHalf * cam.position.z / K, halfW = halfH * (size.width / Math.max(1, size.height));
      const clampAxis = (c: number, mid: number, half: number, view: number) =>
        half <= view ? mid : Math.max(mid - half + view, Math.min(mid + half - view, c));
      cam.position.x = clampAxis(cam.position.x / K, bounds.cx, bounds.hw, halfW) * K;
      cam.position.y = clampAxis(cam.position.y / K, bounds.cy, bounds.hh, halfH) * K;
    }
    cam.lookAt(cam.position.x, cam.position.y, 0);

    // ── Draw ──────────────────────────────────────────────────────────────
    const v = g.view;
    v.scale = (size.height / 2) / (tanHalf * cam.position.z) * K; // px per sim unit
    v.cx = cam.position.x / K;
    v.cy = cam.position.y / K;
    const ctx = layers.overlay?.getContext("2d");
    const top = layers.top?.getContext("2d");
    if (!ctx || !top) return;
    const dpr = gameDpr();
    if (dpr !== g.dpr) fitCanvases(g, layers, dpr);
    for (const c of [ctx, top]) {
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, v.w, v.h);
    }
    // The tour: the finished constellations' strings dim under its own, and fade back after
    g.strings += ((g.show ? STRINGS_ON_SHOW : 1) - g.strings) * (1 - Math.exp(-Math.min(0.1, delta) / STRINGS_FADE));
    const scene = {
      world: w, fx: g.fx, tuning: TUNING, view: v, strings: g.strings,
      starClass, flames: g.flames, warp: g.warp,
      // Moth + butterfly: mothSpan / bflySpan px at the default zoom, scaling with it
      spriteScale: v.scale / PLAY_PX_PER_UNIT,
      // In his tank the moth fits the disc (about 60% of it across)
      mothScale: playing ? undefined : Math.max(0.2, (discR * 2 * 0.6) / TUNING.mothSpan),
      proj: avatarProjection(g, f.moth, w.silk.butterfly, playing, g.fx.rush),
    };
    if (HAS_ART) {
      updateArt(g.art, scene);
      renderWarp(g.art, scene);
      if (!g.warp && g.art.canvas) ctx.drawImage(g.art.canvas, 0, 0, v.w, v.h);
    }
    // The finale (or a scene of it): no HUD on the canvas either, just the show
    const onShow = !!g.show;
    if (playing && !onShow) drawGuides(ctx, scene);
    // The scanner: pings off the nearest unlogged thing, C.O.R's scan beam, the logged flash
    if (playing && g.cor && !onShow) {
      const ts = toScreen(v), b = w.silk.butterfly;
      drawScan(ctx, g.cor.scan, ts.X, ts.Y, ts.R, { x: ts.X(b.x), y: ts.Y(b.y) }, g.cor.time, prefersReducedMotion());
      // Nearby: C.O.R rings what's within about a screen and a half (logged solid, new dashed)
      const age = performance.now() - useCorMenu.getState().nearbyAt;
      const fade = nearbyAlpha(age, NEARBY_MS);
      if (fade > 0) {
        const log = useSurveyLog.getState();
        const reach = 1.5 * Math.hypot(v.w, v.h) / 2 / v.scale;
        const near = (x: number, y: number) => Math.hypot(x - v.cx, y - v.cy) <= reach;
        const things: NearbyThing[] = [];
        for (const st of sky.stars) if (near(st.x, st.y)) things.push({ x: st.x, y: st.y, r: st.r, logged: !!log.stars[String(st.gameId)] });
        for (const o of sights) if (near(o.at.x, o.at.y)) things.push({ x: o.at.x, y: o.at.y, r: Math.min(o.r, 8), logged: !!log.sights[o.id] });
        // The arc's slider: one unlogged thing, nearest the moth first, picked out
        const focus = useCorMenu.getState().nearbyFocus;
        const fresh = things.filter((t) => !t.logged).sort((a, c) => Math.hypot(a.x - b.x, a.y - b.y) - Math.hypot(c.x - b.x, c.y - b.y));
        const picked = focus !== null && fresh.length ? fresh[((focus % fresh.length) + fresh.length) % fresh.length] : null;
        drawNearby(ctx, things, ts.X, ts.Y, ts.R, v.w, v.h, fade, age / 1000, prefersReducedMotion(), picked);
      }
    }
    // The star nodes are the game's overlay: in play (and always without WebGL, where they're the stars)
    if (playing || !scene.flames) drawNodes(ctx, scene);
    drawStrings(ctx, scene);
    if (playing && g.show) {
      const ts = toScreen(v);
      // Every scene's string so far (the tour's stays lit into the coda, and
      // the coda's shows as they reach it, before the music does), and every
      // egg laid (the coda's first are laid before it starts)
      const sh = g.show, t = excerptTime() ?? sh.scenes[0].start, k = sceneAt(sh.scenes, t);
      for (let j = 0; j < sh.scenes.length; j++) {
        const on = j === k || (j < k && sh.scenes[j + 1].follows) || (j === k + 1 && sh.scenes[j].follows);
        if (on) drawRail(ctx, sh.scenes[j], t, ts.X, ts.Y, ts.R);
      }
      for (const sc of sh.scenes) drawEggs(ctx, sc, t, ts.X, ts.Y, ts.R);
    } else drawSilk(ctx, scene);
    // The pulse lights the overlay's lines as it passes (fireworks keep their colours)
    pulseBand(ctx, scene.proj.line, v.w, v.h);
    drawLiveFireworks(ctx, scene);
    drawFlames(ctx, scene); // onto the flames canvas, between the two 2D layers
    // On the site C.O.R is her own (home/cor, over the page); her game self
    // and her glitter only fly in play
    if (playing) drawStreaks(top, scene); // the speed warp, under the glitter
    // In the show C.O.R flies behind a star as she passes it (drawn under
    // the flames' layer, over the fireworks) while the moth goes through it
    // (owner: "one could fly behind the star while one flies through it");
    // elsewhere she's on top
    const bf = w.silk.butterfly;
    const behind = onShow && sky.stars.some((st) => Math.hypot(st.x - bf.x, st.y - bf.y) < st.r * 2.5 + 1.5);
    // C.O.R as much of her as has built (a finale jump), and her bits
    if (playing) {
      const ts = toScreen(v), bx = ts.X(bf.x), by = ts.Y(bf.y), on = behind ? ctx : top;
      drawBuilt(on, mothBuilt(g.corBeam, nowS), bx, by, TUNING.bflySpan * (scene.spriteScale ?? 1) * 2, prefersReducedMotion(), () => drawSwarm(on, scene));
      if (beamRunning(g.corBeam, nowS)) drawBeam(top, g.corBeam, bx, by, nowS);
      else g.corBeam = null;
    }
    if (playing && !onShow) {
      drawSlingshot(top, scene); // the thruster bar is gone from play: the trail shows boost
      drawTieProgress(top, scene, CONSTELLATION_NAMES);
    }
    // The moth, as much of him as has digitized; the bits still flying to him
    {
      const ts = toScreen(v), mx = ts.X(f.moth.x), my = ts.Y(f.moth.y);
      const span = TUNING.mothSpan * (scene.mothScale ?? scene.spriteScale);
      if (g.mothIn) drawBuilt(top, mothBuilt(g.beam, nowS), mx, my, span, prefersReducedMotion(), () => drawMoth(top, scene));
      if (beamRunning(g.beam, nowS)) drawBeam(top, g.beam, mx, my, nowS);
      else g.beam = null;
    }
    // LOGGED stamps rising off the moth
    if (playing && g.cor && !onShow) {
      const ts = toScreen(v);
      drawStamps(top, g.cor.scan.stamps, ts.X(f.moth.x), ts.Y(f.moth.y), g.cor.time, STAMP_TIME, prefersReducedMotion());
    }

    // A few frames in (shaders compiled, everything drawn once): show the sky
    // (and the sky's bakes drawn: they compile in parallel now, render/bake)
    if (readyFrames.current < 3 && bakesPending() === 0 && ++readyFrames.current === 3) onReady?.();
  });

  return null;
}

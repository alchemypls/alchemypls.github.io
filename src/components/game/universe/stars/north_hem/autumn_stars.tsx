"use client";

import { useMemo, useState, useEffect } from "react";
import { GameStar } from "../../../types";
import ConstellationZones, { ZoneData } from "../ConstellationZones";
import DSOLayer, { DSOData } from "../../space/DSOLayer";
import SkyStars, { SkyStarData } from "../../space/SkyStars";
import MilkyWay from "../../space/MilkyWay";
import Cirrus from "../../space/Cirrus";
import NebulaField from "../../space/NebulaField";
import SkyCache, { SKY_CACHE } from "../../space/SkyCache";
import SkyPlay, { PlayLayers } from "../../../play/SkyPlay";
import { ConstellationFeature, FIELD_BG_MARGIN_DEG, growField, skyField } from "../../../sim/sky";
import { fetchJson } from "../../../io";
import { useSurveyStore } from "@/store/surveyStore";

const AUTUMN_CONSTELLATIONS = [
  'And', 'Peg', 'Psc', 'Cet', 'Ari', 'Tri', 'Cas', 'Per', 'Aqr', 'Scl', 'Phe', 'PsA', 'Gru'
];

interface UniverseData {
  nodes: GameStar[];
  zones: ZoneData[];
  features: ConstellationFeature[];
  sky: SkyStarData;
  dsos: DSOData[];
}

let universeData: Promise<UniverseData> | null = null;

/**
 * Everything the sky needs, fetched once and shared (same arrays every time),
 * so the whole scene appears together instead of layer by layer.
 */
function loadUniverseData() {
  universeData ??= Promise.all([
    fetchJson<GameStar[]>('/data/autumn_nodes.json'),
    fetchJson<ZoneData[]>('/data/constellation_zones.json'),
    fetchJson<{ features?: ConstellationFeature[] }>('/data/constellations.json'),
    fetchJson<SkyStarData>('/data/sky_stars.json'),
    fetchJson<DSOData[]>('/data/autumn_dsos.json'),
  ]).then(([nodes, zones, consts, sky, dsos]) => ({
    nodes,
    zones,
    // Only the autumn constellations
    features: (consts.features ?? []).filter((f) => AUTUMN_CONSTELLATIONS.includes(f.id)),
    sky,
    dsos,
  }));
  universeData.catch(() => { universeData = null; }); // let a later mount retry
  return universeData;
}

export default function Universe({ layers, onReady }: { layers: PlayLayers; onReady?: () => void }) {
  const [data, setData] = useState<UniverseData | null>(null);

  const scannedNodeIds = useSurveyStore(state => state.scannedNodeIds);
  const unlockConstellation = useSurveyStore(state => state.unlockConstellation);

  // Load Data (once per page — effects can re-run, e.g. when something in
  // the scene suspends, and the game must keep the same star arrays)
  useEffect(() => {
    loadUniverseData().then(setData).catch(err => console.error("Failed to load universe data", err));
  }, []);

  /** The play field, and the background drawn a little past it. */
  const field = useMemo(() => (data ? skyField(data.nodes) : null), [data]);
  const bgField = useMemo(() => (field ? growField(field, FIELD_BG_MARGIN_DEG) : null), [field]);

  // A constellation unlocks once all its stars are scanned
  useEffect(() => {
    if (!data) return;
    const byConstellation = new Map<string, (string | number)[]>();
    for (const star of data.nodes) {
      if (!star.constellationId) continue;
      if (!byConstellation.has(star.constellationId)) byConstellation.set(star.constellationId, []);
      byConstellation.get(star.constellationId)!.push(star.id);
    }
    byConstellation.forEach((ids, constId) => {
      if (ids.every(id => scannedNodeIds.includes(id))) unlockConstellation(constId);
    });
  }, [data, scannedNodeIds, unlockConstellation]);

  if (!data || !field || !bgField) return null;

  return (
    <group>
      {SKY_CACHE ? (
        // Prototype: the still layers drawn once and reused (all add light, so the
        // deep-sky objects can go in with them, under the stars)
        <SkyCache>
          <MilkyWay field={bgField} />
          <Cirrus field={bgField} />
          <NebulaField />
          <DSOLayer dsos={data.dsos} />
        </SkyCache>
      ) : (
        <>
          <MilkyWay field={bgField} />
          <Cirrus field={bgField} />
          <NebulaField />
        </>
      )}
      <SkyStars data={data.sky} field={bgField} />
      {!SKY_CACHE && <DSOLayer dsos={data.dsos} />}
      <ConstellationZones zones={data.zones} />
      {/* The game: stars as plasma suns, red-string figures, moth + butterfly (drawn over the scene) */}
      <SkyPlay nodes={data.nodes} features={data.features} dsos={data.dsos} field={field} layers={layers} onReady={onReady} />
    </group>
  );
}

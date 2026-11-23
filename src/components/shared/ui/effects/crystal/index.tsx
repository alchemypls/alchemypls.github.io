"use client";

import CrystalRoot from "./context";
import CrystalGlass from "./Glass";
import CrystalFiligree from "./Filigree";
import CrystalCorner from "./Corner";
import CrystalNebula from "./Nebula";
import CrystalAura from "./Aura";
import CrystalSparkles from "./Sparkles";
import CrystalWireframe from "./Wireframe";
import CrystalPulse from "./Pulse";

export const Crystal = Object.assign(CrystalRoot, {
  Glass: CrystalGlass,
  Filigree: CrystalFiligree,
  Corner: CrystalCorner,
  Nebula: CrystalNebula,
  Aura: CrystalAura,
  Sparkles: CrystalSparkles,
  Wireframe: CrystalWireframe,
  Pulse: CrystalPulse,
});

export {
  CrystalGlass,
  CrystalFiligree,
  CrystalCorner,
  CrystalNebula,
  CrystalAura,
  CrystalSparkles,
  CrystalWireframe,
  CrystalPulse,
};

export { useCrystal } from "./context";
export type { CrystalContextValue, CrystalRootProps, SublayerProps } from "./context";
export { TopCornerSpacers, BottomCornerSpacers } from "./CornerSpacers";

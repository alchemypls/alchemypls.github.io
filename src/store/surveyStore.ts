import { create } from 'zustand';

interface SurveyState {
  scannedNodeIds: (string | number)[];
  /** Stars C.O-R.I has inspected (read out their info), in order — the player's star log. */
  inspectedStars: (string | number)[];
  unlockedConstellations: string[];
  /** Constellation the butterfly is latched in right now (its boundary shows), or null. */
  activeConstellation: string | null;
  scannerState: 'far' | 'close' | 'scannable' | 'complete';
  devZoom: number;
  showZoneLines: boolean;

  // Game State
  isGameActive: boolean;
  setGameActive: (active: boolean) => void;

  addScannedNode: (id: string | number) => void;
  addInspectedStars: (ids: (string | number)[]) => void;
  unlockConstellation: (id: string) => void;
  setActiveConstellation: (id: string | null) => void;
  setScannerState: (state: 'far' | 'close' | 'scannable' | 'complete') => void;
  setDevZoom: (zoom: number) => void;
  toggleZoneLines: () => void;
  resetProgress: () => void;
}

export const useSurveyStore = create<SurveyState>((set) => ({
  scannedNodeIds: [],
  inspectedStars: [],
  unlockedConstellations: [],
  activeConstellation: null,
  scannerState: 'far',
  devZoom: 25,
  showZoneLines: true,

  isGameActive: false,
  setGameActive: (active) => set({ isGameActive: active }),

  addScannedNode: (id) => set((state) => ({
    scannedNodeIds: state.scannedNodeIds.includes(id) ? state.scannedNodeIds : [...state.scannedNodeIds, id]
  })),
  addInspectedStars: (ids) => set((state) => {
    const add = ids.filter((id) => !state.inspectedStars.includes(id));
    return add.length ? { inspectedStars: [...state.inspectedStars, ...add] } : state;
  }),
  unlockConstellation: (id) => set((state) => ({
    unlockedConstellations: state.unlockedConstellations.includes(id)
      ? state.unlockedConstellations
      : [...state.unlockedConstellations, id]
  })),
  setActiveConstellation: (id) => set({ activeConstellation: id }),
  setScannerState: (scannerState) => set({ scannerState }),
  setDevZoom: (zoom: number) => set({ devZoom: zoom }),
  toggleZoneLines: () => set((state) => ({ showZoneLines: !state.showZoneLines })),

  resetProgress: () => set({
    scannedNodeIds: [],
    unlockedConstellations: [],
  }),
}));

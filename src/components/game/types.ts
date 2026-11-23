export interface GameStar {
  id: string | number;
  pos: [number, number, number];
  ra: number;
  dec: number;
  mag: number;
  spect: string;
  isNode: boolean;
  constellationId: string;
  proper?: string;
  hip?: string;
}

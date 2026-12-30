export interface Sheet {
  title?: string;
  width: number;
  height: number;
  land: string;
  ours: string;
  lakes: string;
  rivers: string;
  borders: string;
  peaks?: [number, number][];
  names?: { text: string; x: number; y: number; sea: boolean }[];
  compass?: [number, number];
}

export interface Region {
  name: string;
  map: string;
  /** The position as a percentage of the sheet. */
  x: number;
  y: number;
  /** From the place to its bottles, in em. */
  shift: [number, number];
}

/** The map as `tools/build-map.ts` writes it. */
export interface MapData {
  sheets: Record<string, Sheet>;
  regions: Record<string, Region>;
}

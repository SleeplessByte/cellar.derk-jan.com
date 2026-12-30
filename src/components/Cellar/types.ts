import type { FINISH, GLASS, SHAPES } from "../Bottle/shapes";

/** Where a label sits on the bottle, in centimetres, and how far it goes round in radians. */
interface Label {
  image: string;
  height: number;
  centre: number;
  arc: number;
}

interface NeckLabel {
  image: string;
  bottom: number;
  top: number;
  arc: number;
  gap: number;
}

/** A wine as `tools/build_data.py` writes it. */
export interface WineRecord {
  id: number;
  producer: string;
  name: string;
  vintage: number | null;
  type: string;
  /** The day as YYYY-MM-DD. */
  safeUntil: string;
  bestMoment: string;
  /** Its shelf, such as "2. Before summer". */
  group: string;
  condition: string;
  grape: string | null;
  region: string;
  country: string;
  alcohol: number | null;
  size: number;
  lot: string | null;
  basis: "From source" | "Adapted from source" | "Estimate";
  why: string;
  sources: { text: string; url: string }[];
  pairings: string[];
  pairingsFromLabel: boolean;
  serveAt: string;
  mapRegion: string;
  look: {
    shape: keyof typeof SHAPES;
    glass: keyof typeof GLASS | "clear";
    capsule: string;
    finish: keyof typeof FINISH;
    /** The colour of the wine, which only shows through clear glass. */
    wine?: string;
  };
  labels: { front: Label; back?: Label; neck?: NeckLabel };
}

export type Colour = "Red" | "White" | "Rosé" | "Tawny";

/** A wine with what the page derives from its record. */
export interface Wine extends WineRecord {
  daysLeft: number;
  isDue: boolean;
  isReady: boolean;
  colour: Colour;
  tags: string[];
  kind: string;
  searchText: string;
}

interface Emptied {
  by: string;
  isMine: boolean;
  at: number;
}

export interface Rating {
  id: number;
  wine: number;
  stars: number | null;
  comment: string;
  by: string;
  isMine: boolean;
  at: number;
}

export interface CellarState {
  bottles: Record<number, { count: number; emptied: Emptied[] }>;
  ratings: Rating[];
}

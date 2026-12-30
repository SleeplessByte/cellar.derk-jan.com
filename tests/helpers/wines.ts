import { createHash } from "node:crypto";
import sharp from "sharp";
import type { WineRecord } from "../../src/components/Cellar/types.ts";
import type { MapData } from "../../src/components/Map/types.ts";

const DAY = 86_400_000;

const dateIn = (days: number) =>
  new Date(Date.now() + days * DAY).toISOString().slice(0, 10);

async function createLabel(colour: string) {
  const { data } = await sharp({
    create: { width: 300, height: 400, channels: 3, background: colour },
  })
    .webp()
    .toBuffer({ resolveWithObject: true });
  const hash = createHash("sha256").update(data).digest("hex");
  return { name: `${hash}.webp`, data };
}

const front = await createLabel("#f2ead8");
const back = await createLabel("#c8d4e0");
export const LABELS = [front, back];

/** An invented wine: nothing in the tests may come from the real collection. */
function createWine(
  id: number,
  name: string,
  changes: Partial<WineRecord> = {},
): WineRecord {
  return {
    id,
    producer: "Testhouse",
    name,
    vintage: 2021,
    type: "Red",
    safeUntil: dateIn(400),
    bestMoment: "Any winter evening",
    group: "2. Next year",
    condition: "Ready",
    grape: "Invento",
    region: "Upper Testing",
    country: "Examplia",
    alcohol: 0.135,
    size: 750,
    lot: null,
    basis: "Estimate",
    why: "Made up for the tests.",
    sources: [],
    pairings: ["Bread"],
    pairingsFromLabel: false,
    serveAt: "16 °C",
    mapRegion: "upper",
    look: {
      shape: "bordeaux",
      glass: "green",
      capsule: "#7c1f2c",
      finish: "foil",
    },
    labels: {
      front: { image: front.name, height: 9, centre: 9, arc: 2 },
      back: { image: back.name, height: 8, centre: 9, arc: 2 },
    },
    ...changes,
  };
}

export const WINES = [
  createWine(1, "First Red", {
    safeUntil: dateIn(10),
    condition: "Drink soon",
    group: "1. This month",
  }),
  createWine(2, "Second White", {
    type: "White",
    grape: "Blanco",
    pairings: ["Oysters"],
  }),
  createWine(3, "Third Pink", {
    type: "Rosé, sparkling",
    look: {
      shape: "sparkling",
      glass: "clear",
      capsule: "#202020",
      finish: "foil",
      wine: "#ff8fa3",
    },
  }),
  createWine(4, "Fourth Port", {
    type: "Fortified tawny",
    vintage: null,
    mapRegion: "island",
    country: "Farland",
    sources: [{ text: "An example", url: "https://example.com/" }],
    // Its back is not photographed yet.
    labels: { front: { image: front.name, height: 9, centre: 9, arc: 2 } },
  }),
  createWine(5, "Fifth Orange", {
    type: "White",
    safeUntil: dateIn(20),
    condition: "Drink soon",
    group: "1. This month",
    size: 375,
  }),
];

/** How many bottles of each wine the tests start with. */
export const STOCK: Record<number, number> = { 1: 1, 2: 3, 3: 1, 4: 1, 5: 1 };

export const DUTCH = {
  "1. This month": "1. Deze maand",
  "Drink soon": "Snel drinken",
  Oysters: "Oesters",
  "Upper Testing": "Boven-Testen",
};

const square = "M10 10l80 0 0 80 -80 0z";
const sheet = {
  land: square,
  ours: square,
  lakes: "",
  rivers: "",
  borders: "",
};
export const MAP: MapData = {
  sheets: {
    europe: {
      ...sheet,
      width: 1300,
      height: 860,
      peaks: [[50, 50]],
      names: [],
    },
    far: { ...sheet, title: "Farland", width: 400, height: 400 },
  },
  regions: {
    upper: {
      name: "Upper Testing",
      map: "europe",
      x: 40,
      y: 50,
      shift: [2, 2],
    },
    island: { name: "Island", map: "far", x: 50, y: 50, shift: [1, 1] },
  },
};

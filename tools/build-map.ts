// Turns Natural Earth data (public domain) and regions.json into map.json.
import { statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import {
  geoArea,
  geoAzimuthalEqualArea,
  geoConicConformal,
  geoPath,
  type GeoPermissibleObjects,
  type GeoProjection,
} from "d3-geo";
import type {
  Feature,
  FeatureCollection,
  Geometry,
  MultiPolygon,
  Polygon,
  Position,
} from "geojson";
import { feature, merge, mesh } from "topojson-client";
import type {
  GeometryCollection,
  MultiPolygon as TopoMultiPolygon,
  Polygon as TopoPolygon,
  Topology,
} from "topojson-specification";
import type { WineRecord } from "../src/components/Cellar/types.ts";
import type { MapData, Region, Sheet } from "../src/components/Map/types.ts";
import { privatePath, readPrivateJson } from "./private-folder.ts";

type Point = [number, number];
type World = Topology<{ countries: GeometryCollection<{ name: string }> }>;
type NaturalEarth = FeatureCollection<Geometry | null, { scalerank: number }>;

interface Regions {
  /** The overseas sheets, with how many degrees to show on each side. */
  sheets: Record<
    string,
    { title: string; centre: Point; span: number; borderless?: boolean }
  >;
  names: [text: string, lon: number, lat: number][];
  regions: Record<
    string,
    { name: string; map: string; lon: number; lat: number; shift: Point }
  >;
}

const NATURAL_EARTH =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson";
const EUROPE: Point = [1300, 860];
const OVERSEAS_SIZE = 400;
/** The names in the spreadsheet that Natural Earth writes in another way. */
const COUNTRY_NAMES: Record<string, string> = {
  USA: "United States of America",
};
const SEAS: [text: string, lon: number, lat: number][] = [
  ["Bay of Biscay", -5.2, 45.6],
  ["Mediterranean Sea", 5.6, 38.5],
  ["Atlantic Ocean", -9.2, 48.3],
];
/** The drawn peaks, placed by hand along the real ranges. */
const PEAKS: Record<string, Point[]> = {
  Alps: [
    [6.6, 44.4],
    [6.9, 45.2],
    [7.3, 45.9],
    [8.1, 46.4],
    [9, 46.5],
    [9.9, 46.6],
    [10.7, 46.9],
    [12.3, 47],
    [13.4, 47.1],
  ],
  Pyrenees: [
    [-1.1, 42.95],
    [-0.2, 42.8],
    [0.7, 42.65],
    [1.6, 42.55],
    [2.4, 42.45],
  ],
  Apennines: [
    [9.7, 44.45],
    [13.4, 42.4],
    [14.3, 41.6],
    [15.6, 40.5],
  ],
  "Cantabrian Mountains": [
    [-6.2, 43.05],
    [-5.2, 43.1],
    [-4.2, 43.1],
  ],
  Carpathians: [
    [19.2, 49.1],
    [20.2, 49.2],
    [22.8, 48.7],
    [23.7, 48.2],
  ],
  "Massif Central": [
    [2.7, 45.2],
    [3.1, 44.7],
  ],
  "Sierra Nevada and Sistema Central": [
    [-3.6, 37.1],
    [-5, 40.3],
    [-3.9, 40.9],
  ],
  "Dinaric Alps": [
    [16.2, 44.2],
    [17.2, 43.7],
    [18.3, 43.2],
  ],
};

const round = (number: number) => Math.round(number * 10) / 10;

async function download(name: string) {
  const response = await fetch(`${NATURAL_EARTH}/${name}.geojson`);
  if (!response.ok) {
    throw new Error(`${name}: ${response.status}`);
  }
  return (await response.json()) as NaturalEarth;
}

/**
 * Shorten an SVG path, because the full detail would be megabytes.
 *
 * @param path the path, with absolute M, L and Z commands
 * @param limits the shortest distance between points, and the smallest shape
 * @returns the path with relative commands
 */
function simplify(
  path: string | null,
  { tolerance, minArea }: { tolerance: number; minArea: number },
) {
  return (path ?? "")
    .split("M")
    .filter(Boolean)
    .map((part) => {
      const isClosed = part.endsWith("Z");
      const [first, ...rest] = part
        .replace("Z", "")
        .split("L")
        .map((pair) => pair.split(",").map(Number) as Point);
      const points = [first];
      for (const point of rest) {
        const [x, y] = points[points.length - 1];
        if (Math.hypot(point[0] - x, point[1] - y) >= tolerance) {
          points.push(point);
        }
      }
      const doubleArea = points.reduce((sum, [x, y], index) => {
        const [nextX, nextY] = points[(index + 1) % points.length];
        return sum + x * nextY - nextX * y;
      }, 0);
      if (
        points.length < 2 ||
        (isClosed && Math.abs(doubleArea) / 2 < minArea)
      ) {
        return "";
      }
      let [x, y] = first.map(round);
      let result = `M${x} ${y}l`;
      for (const point of points.slice(1)) {
        const steps = [round(point[0] - x), round(point[1] - y)];
        result += steps
          .map((step) => (step < 0 ? String(step) : ` ${step}`))
          .join("");
        x = round(x + steps[0]);
        y = round(y + steps[1]);
      }
      return result + (isClosed ? "z" : "");
    })
    .join("");
}

/** Leave out slivers drawn the wrong way round, which would cover the whole globe. */
function withoutReversedRings(shape: Polygon | MultiPolygon): MultiPolygon {
  const polygons =
    shape.type === "Polygon" ? [shape.coordinates] : shape.coordinates;
  const isSound = (ring: Position[], index: number) =>
    geoArea({ type: "Polygon", coordinates: [ring] }) > 2 * Math.PI ===
    index > 0;
  return {
    type: "MultiPolygon",
    coordinates: polygons
      .map((rings) => rings.filter(isSound))
      .filter((rings) => rings.length),
  };
}

async function buildMap(
  { sheets: overseas, names, regions }: Regions,
  ourCountries: Set<string>,
): Promise<MapData> {
  const require = createRequire(import.meta.url);
  const coarse = require("world-atlas/countries-50m.json") as World;
  const fine = require("world-atlas/countries-10m.json") as World;
  const [rivers, lakes] = await Promise.all([
    download("ne_10m_rivers_lake_centerlines"),
    download("ne_10m_lakes"),
  ]);

  function drawSheet(
    world: World,
    projection: GeoProjection,
    [width, height]: Point,
    limits: { detail: number; tolerance: number; minArea: number },
    isBorderless = false,
  ): Sheet {
    projection.clipExtent([
      [-30, -30],
      [width + 30, height + 30],
    ]);
    const toPath = geoPath(projection);
    const path = (shape: GeoPermissibleObjects) =>
      simplify(toPath(shape), limits);
    const visible = ({ features }: NaturalEarth) => ({
      type: "FeatureCollection" as const,
      features: features.filter(
        (item): item is Feature<Geometry, { scalerank: number }> =>
          item.geometry !== null && item.properties.scalerank <= limits.detail,
      ),
    });
    const { countries } = world.objects;
    const ours = feature(world, countries).features.filter(({ properties }) =>
      ourCountries.has(properties.name),
    );
    const land = path(
      withoutReversedRings(
        merge(
          world,
          countries.geometries as (TopoPolygon | TopoMultiPolygon)[],
        ),
      ),
    );
    return {
      width,
      height,
      land,
      ours: isBorderless
        ? land
        : path({
            type: "GeometryCollection",
            geometries: ours.map(({ geometry }) =>
              withoutReversedRings(geometry as Polygon | MultiPolygon),
            ),
          }),
      borders: isBorderless
        ? ""
        : path(mesh(world, countries, (a, b) => a !== b)),
      rivers: path(visible(rivers)),
      lakes: path(visible(lakes)),
    };
  }

  const europe = geoConicConformal()
    .rotate([-6.5, 0])
    .parallels([40, 50])
    .fitExtent([[0, 0], EUROPE], {
      type: "MultiPoint",
      coordinates: [
        [-10.4, 43],
        [23.6, 43],
        [6, 36.6],
        [6, 51.6],
      ],
    });
  const place = (projection: GeoProjection, position: Point) =>
    projection(position)!.map(round) as Point;
  const nameAt =
    (sea: boolean) =>
    ([text, lon, lat]: [string, number, number]) => {
      const [x, y] = place(europe, [lon, lat]);
      return { text, x, y, sea };
    };

  const projections: Record<string, GeoProjection> = { europe };
  const sheets: Record<string, Sheet> = {
    europe: {
      ...drawSheet(coarse, europe, EUROPE, {
        detail: 5,
        tolerance: 0.35,
        minArea: 1.2,
      }),
      peaks: Object.values(PEAKS)
        .flat()
        .map((peak) => place(europe, peak))
        .sort((a, b) => a[1] - b[1]),
      names: [...names.map(nameAt(false)), ...SEAS.map(nameAt(true))],
      compass: [1168, 742],
    },
  };
  for (const [key, { title, centre, span, borderless }] of Object.entries(
    overseas,
  )) {
    projections[key] = geoAzimuthalEqualArea()
      .rotate([-centre[0], -centre[1]])
      .clipAngle(span * 2.2)
      .translate([OVERSEAS_SIZE / 2, OVERSEAS_SIZE / 2])
      .scale(OVERSEAS_SIZE / 2 / (span * (Math.PI / 180)));
    sheets[key] = {
      title,
      ...drawSheet(
        fine,
        projections[key],
        [OVERSEAS_SIZE, OVERSEAS_SIZE],
        { detail: 7, tolerance: 0.7, minArea: 2 },
        borderless,
      ),
    };
  }

  const placed = Object.entries(regions).map(
    ([key, { name, map, lon, lat, shift }]): [string, Region] => {
      const [x, y] = projections[map]([lon, lat])!;
      const { width, height } = sheets[map];
      return [
        key,
        {
          name,
          map,
          x: round((x / width) * 100),
          y: round((y / height) * 100),
          shift,
        },
      ];
    },
  );
  return { sheets, regions: Object.fromEntries(placed) };
}

const changedAt = (path: string) =>
  statSync(path, { throwIfNoEntry: false })?.mtimeMs ?? 0;

const output = privatePath("map.json");
// A wine from a new country also needs a new region.
const inputs = [privatePath("regions.json"), import.meta.filename];
if (inputs.every((input) => changedAt(input) < changedAt(output))) {
  console.log("map.json: no change");
} else {
  const wines = readPrivateJson("data.json") as WineRecord[];
  const map = await buildMap(
    readPrivateJson("regions.json") as Regions,
    new Set(wines.map(({ country }) => COUNTRY_NAMES[country] ?? country)),
  );
  writeFileSync(output, JSON.stringify(map));
  console.log(
    `map.json: ${Object.keys(map.sheets).length} sheets, ${Object.keys(map.regions).length} regions`,
  );
}

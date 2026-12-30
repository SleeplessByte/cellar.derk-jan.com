import { type Lang, TEXTS } from "../../i18n";
import { plain, TIME_ZONE } from "./text";
import type { Colour, Wine, WineRecord } from "./types";

type Style = "Sparkling" | "Sweet";

const SOON_DAYS = 35;
const DAY = 86_400_000;

function colourOf(type: string): Colour {
  if (type.includes("tawny")) {
    return "Tawny";
  }
  if (type.includes("ros")) {
    return "Rosé";
  }
  return type.includes("red") ? "Red" : "White";
}

/** Give today as YYYY-MM-DD where the wine is, because the server runs in UTC. */
export const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format();

interface Language {
  lang: Lang;
  /** Translates a text from the spreadsheet. */
  translate: (text: string) => string;
}

function translateWine(
  wine: WineRecord,
  translate: Language["translate"],
): WineRecord {
  return {
    ...wine,
    bestMoment: translate(wine.bestMoment),
    condition: translate(wine.condition),
    grape: wine.grape && translate(wine.grape),
    region: translate(wine.region),
    country: translate(wine.country),
    lot: wine.lot && translate(wine.lot),
    why: translate(wine.why),
    sources: wine.sources.map(({ text, url }) => ({
      text: translate(text),
      url,
    })),
    pairings: wine.pairings.map(translate),
    serveAt: translate(wine.serveAt),
  };
}

/**
 * Add what the page derives from a wine, and translate its texts.
 *
 * @param record the record from the database
 * @param day today as YYYY-MM-DD
 * @param language the language of the page
 * @returns the wine with its days left, colour, tags and search text
 */
export function describeWine(
  record: WineRecord,
  day: string,
  { lang, translate }: Language,
): Wine {
  const t = TEXTS[lang];
  const wine = translateWine(record, translate);
  const daysLeft = Math.round(
    (Date.parse(record.safeUntil) - Date.parse(day)) / DAY,
  );
  const type = record.type.toLowerCase();
  const colour = colourOf(type);
  const styles: Style[] = [];
  if (type.includes("spark")) {
    styles.push("Sparkling");
  }
  if (/sweet|fortified/.test(type)) {
    styles.push("Sweet");
  }
  const kind = [t.colours[colour]];
  if (colour !== "Tawny" && styles.length) {
    kind.push(styles.map((style) => t.styles[style]).join(` ${t.and} `));
  }
  // The English words stay in, because many people know a wine by them.
  const words = [record, wine].flatMap((version) => [
    version.producer,
    version.name,
    version.vintage,
    version.type,
    version.grape,
    version.region,
    version.country,
    ...version.pairings,
  ]);
  return {
    ...wine,
    daysLeft,
    isDue: daysLeft <= SOON_DAYS,
    isReady: record.condition.startsWith("Ready"),
    colour,
    tags: [colour, ...styles],
    kind: kind.join(", "),
    searchText: plain([...words, ...kind].join(" ")),
  };
}

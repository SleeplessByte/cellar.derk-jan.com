import type { MapData } from "../components/Map/types";
import type { WineRecord } from "../components/Cellar/types";
import type { Lang } from "../i18n";
import { sql } from "./database";

export async function readWines() {
  const rows = await sql<{ record: WineRecord }>`
    SELECT record FROM wines ORDER BY position`;
  return rows.map(({ record }) => record);
}

/**
 * Read a label image, the map or the translations.
 *
 * @param name the name of the file
 * @returns its content, or nothing when it does not exist
 */
export async function readFile(name: string) {
  // As text, because the drivers disagree on how to return bytes.
  const [file] = await sql<{ body: string }>`
    SELECT encode(body, 'base64') AS body FROM files WHERE name = ${name}`;
  if (!file) {
    return undefined;
  }
  return Buffer.from(file.body, "base64");
}

/**
 * Give the function that translates the texts about the wines.
 *
 * They are in the database instead of with the other texts, because they tell
 * what is in the cellar.
 *
 * @param lang the language
 * @returns a function that leaves a text without a translation as it is
 */
export async function readTranslator(lang: Lang) {
  const file = lang === "en" ? undefined : await readFile(`${lang}.json`);
  const translations = new Map(
    Object.entries(
      JSON.parse(file?.toString("utf8") ?? "{}") as Record<string, string>,
    ),
  );
  return (text: string) => translations.get(text) ?? text;
}

export async function readMap() {
  const file = await readFile("map.json");
  if (!file) {
    return undefined;
  }
  return JSON.parse(file.toString("utf8")) as MapData;
}

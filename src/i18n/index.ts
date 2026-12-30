import { en } from "./en";
import { nl } from "./nl";

export type Texts = typeof en;
export type Lang = "en" | "nl";

export const TEXTS: Record<Lang, Texts> = { en, nl };
export const LOCALES: Record<Lang, string> = { en: "en-GB", nl: "nl-NL" };

export const isLang = (text: string): text is Lang =>
  Object.hasOwn(TEXTS, text);

/**
 * Choose the language that a visitor prefers.
 *
 * @param header the Accept-Language header, such as "nl-BE,nl;q=0.9,en;q=0.8"
 * @returns the first language that the site has, or else English
 */
export function chooseLang(header: string | null): Lang {
  const wanted = (header ?? "")
    .split(",")
    .map((part) => {
      const [tag, quality] = part.trim().split(/\s*;\s*q=/);
      return {
        lang: tag.split("-")[0].toLowerCase(),
        quality: quality === undefined ? 1 : Number(quality),
      };
    })
    .filter(({ quality }) => quality > 0)
    .sort((a, b) => b.quality - a.quality);
  return wanted.map(({ lang }) => lang).find(isLang) ?? "en";
}

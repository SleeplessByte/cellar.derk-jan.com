import { type Lang, LOCALES } from "../../i18n";

/** The cellar is in the Netherlands, but the server runs in UTC. */
export const TIME_ZONE = "Europe/Amsterdam";

/** Lower case without accents, so that "cafe" finds "café". */
export const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** The text of the badge on a bottle; one bottle needs no badge. */
export const timesText = (count: number) => (count > 1 ? `×${count}` : "");

export const starText = (count: number) =>
  "★".repeat(count) + "☆".repeat(5 - count);

/**
 * Write a day in words.
 *
 * @param day the day as YYYY-MM-DD, or a moment in milliseconds
 * @param lang the language
 * @param withYear whether to add the year
 * @returns the day, such as "31 January 2027"
 */
export function formatDay(day: string | number, lang: Lang, withYear = true) {
  return new Date(day).toLocaleDateString(LOCALES[lang], {
    day: "numeric",
    month: "long",
    year: withYear ? "numeric" : undefined,
    // A day without a time is midnight in UTC.
    timeZone: typeof day === "string" ? "UTC" : TIME_ZONE,
  });
}

export const formatMoment = (moment: number, lang: Lang) =>
  new Date(moment).toLocaleString(LOCALES[lang], {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  });

export const fullName = ({
  name,
  vintage,
}: {
  name: string;
  vintage: number | null;
}) => (vintage ? `${name} ${vintage}` : name);

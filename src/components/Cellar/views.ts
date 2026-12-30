import { type Lang, TEXTS } from "../../i18n";
import { formatDay, plain, starText, timesText } from "./text";
import type { CellarState, Wine } from "./types";

export const VIEWS = ["cellar", "archive", "map"] as const;
export type View = (typeof VIEWS)[number];

export const TYPES = [
  "All",
  "Red",
  "White",
  "Rosé",
  "Sparkling",
  "Sweet",
] as const;
export type Type = (typeof TYPES)[number];

const FINISHED_STAYS = 86_400_000;

export const bottlesLeft = ({ bottles }: CellarState, { id }: Wine) =>
  bottles[id]?.count ?? 0;

/** The moment that somebody last emptied a bottle, or 0 when nobody did. */
const finishedAt = ({ bottles }: CellarState, { id }: Wine) =>
  bottles[id]?.emptied[0]?.at ?? 0;

/**
 * Tell whether a wine belongs in the archive.
 *
 * @param state the bottles
 * @param wine the wine
 * @returns whether its bottles are empty
 */
export const isFinished = (state: CellarState, wine: Wine) =>
  !bottlesLeft(state, wine) && finishedAt(state, wine) > 0;

/**
 * Tell whether the owner took all bottles of a wine away.
 *
 * Nobody emptied one, so the wine belongs in no view.
 *
 * @param state the bottles
 * @param wine the wine
 * @returns whether it has no bottles, also no empty ones
 */
export const isTakenAway = (state: CellarState, wine: Wine) =>
  !bottlesLeft(state, wine) && !finishedAt(state, wine);

export const totalBottles = (state: CellarState, wines: Wine[]) =>
  wines.reduce((sum, wine) => sum + bottlesLeft(state, wine), 0);

/**
 * Tell whether a wine stands in the cellar.
 *
 * A finished wine stays for a day, so that a group sees what it opened.
 *
 * @param state the bottles
 * @param wine the wine
 * @returns whether it has a place on a shelf
 */
const isOnShelf = (state: CellarState, wine: Wine) =>
  bottlesLeft(state, wine) > 0 ||
  Date.now() - finishedAt(state, wine) < FINISHED_STAYS;

/**
 * List the wines of a view in shelf order.
 *
 * @param view the view
 * @param wines all wines, in the order of the spreadsheet
 * @param state the bottles
 * @returns the wines
 */
export function winesOf(view: View, wines: Wine[], state: CellarState) {
  if (view === "archive") {
    return wines
      .filter((wine) => isFinished(state, wine))
      .sort((a, b) => finishedAt(state, b) - finishedAt(state, a));
  }
  if (view === "map") {
    return wines.filter((wine) => bottlesLeft(state, wine));
  }
  const place = (wine: Wine) =>
    `${wine.isDue ? "" : wine.group} ${bottlesLeft(state, wine) ? 0 : 1}`;
  return wines
    .filter((wine) => isOnShelf(state, wine))
    .sort((a, b) => place(a).localeCompare(place(b)));
}

export function matches(wine: Wine, type: Type, search: string) {
  const words = plain(search).split(/\s+/).filter(Boolean);
  return (
    (type === "All" || wine.tags.includes(type)) &&
    words.every((word) => wine.searchText.includes(word))
  );
}

export const DUE_SHELF = "due";
export const ARCHIVE_SHELF = "archive";

/**
 * Tell on which shelf a wine stands.
 *
 * @param view the view: in the archive, a finished wine has left the cellar
 * @param state the bottles
 * @param wine the wine
 * @returns the name of the shelf
 */
export function shelfOf(view: View, state: CellarState, wine: Wine) {
  if (
    !isOnShelf(state, wine) ||
    (view === "archive" && !bottlesLeft(state, wine))
  ) {
    return ARCHIVE_SHELF;
  }
  return wine.isDue ? DUE_SHELF : wine.group;
}

/**
 * Count the wines of a type that the filter should mention.
 *
 * @param view the view
 * @param type the type
 * @param list the wines of that view
 * @param state the bottles
 * @returns how many there are, without the finished ones in the cellar
 */
export const countOf = (
  view: View,
  type: Type,
  list: Wine[],
  state: CellarState,
) =>
  list.filter(
    (wine) =>
      matches(wine, type, "") &&
      (view === "archive" || bottlesLeft(state, wine)),
  ).length;

/**
 * Write what the page says about a bottle.
 *
 * @param state the bottles and ratings
 * @param wine the wine
 * @param lang the language
 * @returns the status, whether it is urgent, the number of bottles for the eye and
 *   in words, and the average rating
 */
export function captionOf(state: CellarState, wine: Wine, lang: Lang) {
  const t = TEXTS[lang];
  const count = bottlesLeft(state, wine);
  let status = "";
  if (isFinished(state, wine)) {
    status = t.finishedOn(formatDay(finishedAt(state, wine), lang));
  } else if (!count) {
    status = t.notInCellar;
  } else if (wine.isDue) {
    status = wine.condition;
  }

  const stars = state.ratings.flatMap((rating) =>
    rating.wine === wine.id && rating.stars ? [rating.stars] : [],
  );
  const average = stars.reduce((sum, value) => sum + value, 0) / stars.length;
  return {
    status,
    times: timesText(count),
    bottles: count > 1 ? t.bottles(count) : "",
    isUrgent: count > 0 && wine.isDue,
    stars: stars.length ? starText(Math.round(average)) : "",
    average: stars.length
      ? t.outOfFive(average.toLocaleString(lang, { maximumFractionDigits: 1 }))
      : "",
  };
}

interface Heading {
  title: string;
  lead?: string;
}

function cellarHeading(all: Wine[], state: CellarState, lang: Lang): Heading {
  const t = TEXTS[lang].headings;
  const list = all.filter((wine) => bottlesLeft(state, wine));
  if (!list.length) {
    return { title: t.empty };
  }
  const due = list.filter((wine) => wine.isDue);
  if (!due.length) {
    const [next] = list;
    return {
      title: t.nothingDue,
      lead: t.next(
        `${next.producer} ${next.name}`,
        formatDay(next.safeUntil, lang),
      ),
    };
  }
  const count = totalBottles(state, due);
  const last = due
    .map((wine) => wine.safeUntil)
    .sort()
    .at(-1)!;
  return {
    title: due.every((wine) => wine.daysLeft < 0)
      ? t.pastDate(count)
      : t.openBy(count, formatDay(last, lang, false)),
  };
}

/**
 * Write the title of a view, and the line below it.
 *
 * @param view the view
 * @param list the wines of that view
 * @param state the bottles
 * @param lang the language
 * @returns the texts
 */
export function headingOf(
  view: View,
  list: Wine[],
  state: CellarState,
  lang: Lang,
): Heading {
  const t = TEXTS[lang].headings;
  if (view === "cellar") {
    return cellarHeading(list, state, lang);
  }
  if (view === "map") {
    const countries = new Set(list.map((wine) => wine.country)).size;
    return { title: t.map(totalBottles(state, list), countries) };
  }
  return list.length
    ? { title: t.finished(list.length), lead: t.finishedLead }
    : { title: t.nothingFinished };
}

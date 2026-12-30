import { actions } from "astro:actions";
import { lang, t } from "../../i18n/client";
import { loadFront } from "../Bottle/labels";
import { keepDrawn } from "../Bottle/redraw";
import { makeTurnable, type Turner } from "../Bottle/turnable";
import { setUpSearch } from "../Header/search";
import { loadMap, updateMap } from "../Map/map";
import { setUpShareDialog } from "../ShareDialog/share";
import { toast } from "../Toast/toast";
import { setUpWineDialog } from "../WineDialog/dialog";
import { $, $$ } from "./dom";
import { connect } from "./store";
import type { CellarState, Wine } from "./types";
import {
  bottlesLeft,
  captionOf,
  countOf,
  headingOf,
  isTakenAway,
  matches,
  shelfOf,
  totalBottles,
  type Type,
  type View,
  VIEWS,
  winesOf,
} from "./views";

const SLIDE = 700;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

const data = JSON.parse($("#cellar-data").textContent) as {
  wines: Wine[];
  state: CellarState;
};
const { wines } = data;
const isOwner = "owner" in $("[data-component='cellar']").dataset;
let { state } = data;
let view: View = "cellar";
let type: Type = "All";

const search = setUpSearch(render);
const shelves = $$("[data-shelf]");
const cards = new Map<Wine, { element: HTMLElement; turner: Turner }>();
/** The wines on the page, in order. */
let steps: Wine[] = [];
let drawing: Promise<unknown> = Promise.resolve();
let slides: Animation[] = [];

const isSearching = () => search.value.trim() !== "";

/**
 * List the wines that the page shows now.
 *
 * In the cellar, the search of the owner also finds wines that were taken away,
 * because there is no other way to add a bottle to them again.
 *
 * @returns the wines, in order
 */
function shownWines() {
  const list = winesOf(view, wines, state);
  if (isOwner && view === "cellar" && isSearching()) {
    list.push(...wines.filter((wine) => isTakenAway(state, wine)));
  }
  return list.filter((wine) => matches(wine, type, search.value));
}

const send = connect(() => actions.readState(), {
  onState(next) {
    state = next;
    slideCards(render);
  },
  onStatus(status) {
    const root = $("[data-status]");
    root.dataset.status = status;
    $(".word", root).textContent = t.header.status[status];
  },
});
const dialog = setUpWineDialog({
  getState: () => state,
  getShown: () => steps,
  onClose: () => slideCards(render),
  send,
});

const nextFrame = () =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
  });

/** Draw a bottle after the ones before it, one per frame to keep the page smooth. */
function drawInTurn(wine: Wine) {
  const { element, turner } = cards.get(wine)!;
  drawing = Promise.all([drawing, loadFront(wine)])
    .then(nextFrame)
    .then(() => {
      turner.draw();
      keepDrawn($("canvas", element), () => turner.draw());
      $(".stage", element).classList.add("--drawn");
    });
}

const undrawn = new Set(wines);

// The whole shelf at once, because on a phone the rest is only a swipe away.
const painter = new IntersectionObserver(
  (entries) => {
    const near = new Set(
      entries
        .filter(({ isIntersecting }) => isIntersecting)
        .map(({ target }) => target.parentElement),
    );
    for (const wine of undrawn) {
      const { element } = cards.get(wine)!;
      if (near.has(element.parentElement) && element.offsetParent) {
        undrawn.delete(wine);
        painter.unobserve(element);
        drawInTurn(wine);
      }
    }
  },
  { rootMargin: "500px" },
);

function setUpCard(element: HTMLElement) {
  const wine = wines.find(({ id }) => id === Number(element.dataset.wine))!;
  const turner = makeTurnable(
    $<HTMLCanvasElement>("canvas", element),
    () => wine,
    { peek: true },
  );
  element.onclick = (event) => {
    // The keyboard also clicks, but without a detail.
    if (!event.detail || !turner.wasDragged()) {
      dialog.open(wine);
    }
  };
  cards.set(wine, { element, turner });
  painter.observe(element);
}

function renderCard(wine: Wine) {
  const { element } = cards.get(wine)!;
  const { status, isUrgent, times, bottles, stars, average } = captionOf(
    state,
    wine,
    lang,
  );
  $(".times", element).textContent = times;
  $(".bottles", element).textContent = bottles;
  $(".status", element).textContent = status;
  $(".status", element).classList.toggle("--urgent", isUrgent);
  $(".stars", element).textContent = stars;
  $(".average", element).textContent = average;
  element.classList.toggle("--finished", !bottlesLeft(state, wine));
}

/** Put every card on its shelf, in order, and show the ones of this view. */
function placeCards() {
  const all = winesOf(view, wines, state);
  const shown = shownWines();
  const order = [...all, ...wines.filter((wine) => !all.includes(wine))];
  for (const shelf of shelves) {
    const { shelf: name } = shelf.dataset;
    const list = order.filter((wine) => shelfOf(view, state, wine) === name);
    const row = $(".row", shelf);
    // Not the wines that were taken away: they wait here, but only the search shows them.
    const count = list.filter((wine) => all.includes(wine)).length;
    const columns = Math.min(9, Math.max(5, count));
    row.style.setProperty("--n", String(columns));
    for (const [index, wine] of list.entries()) {
      const { element } = cards.get(wine)!;
      element.hidden = !shown.includes(wine);
      // Moving a card takes its focus away, so only move the ones that have to.
      if (row.children[index] !== element) {
        row.insertBefore(element, row.children[index] ?? null);
      }
    }
    shelf.hidden = view === "map" || !list.some((wine) => shown.includes(wine));
  }
  const isNothingFinished = view === "archive" && !all.length;
  const archive = $("[data-shelf='archive']");
  $(".empty", archive).hidden = !isNothingFinished;
  if (isNothingFinished) {
    archive.hidden = false;
  }
  steps = shown;
}

/** Tell where a bottle is now, also halfway through a slide. */
const placeOf = (card: HTMLElement) =>
  $("canvas", card).getBoundingClientRect();

/**
 * Change the shelves, and let the bottles slide to their new places.
 *
 * The cards themselves stay still, because each of them also draws the board.
 * A card that moves becomes one layer, below the board of the next card.
 *
 * @param change changes the page
 */
function slideCards(change: () => void) {
  const visible = [...cards.values()]
    .map(({ element }) => element)
    .filter((element) => element.offsetParent);
  const before = new Map(visible.map((element) => [element, placeOf(element)]));
  for (const slide of slides) {
    slide.cancel();
  }
  slides = [];
  const focused = document.activeElement;
  change();
  if (focused instanceof HTMLElement && focused !== document.activeElement) {
    focused.focus({ preventScroll: true });
  }
  if (reducedMotion.matches) {
    return;
  }
  for (const [element, { left, top }] of before) {
    const after = placeOf(element);
    const [x, y] = [left - after.left, top - after.top];
    if (element.offsetParent && (x || y)) {
      for (const part of $$(".stage > *, .caption", element)) {
        // Not transform, which already makes the outline of a half bottle smaller.
        const slide = part.animate(
          [{ translate: `${x}px ${y}px` }, { translate: "none" }],
          { duration: SLIDE, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
        );
        slides.push(slide);
      }
    }
  }
}

function renderMap() {
  loadMap(wines, dialog.open)
    .then((buttons) => updateMap(buttons, shownWines(), state))
    .catch(() => toast(t.map.failed));
}

/** Bring the whole page in line with the state, the view, the search and the filter. */
function render() {
  const all = winesOf(view, wines, state);
  const shown = shownWines();

  // Behind the dialog, nobody would see a bottle move.
  if (!dialog.isOpen()) {
    wines.forEach(renderCard);
    placeCards();
  }
  $("[data-component='cellar-map']").hidden = view !== "map" || !shown.length;
  $(".no-match").hidden =
    shown.length > 0 || (!isSearching() && type === "All");
  if (view === "map") {
    renderMap();
  }

  const { title, lead } = headingOf(view, all, state, lang);
  $(".heading").textContent = title;
  $(".lead").textContent = lead ?? "";

  for (const tab of $$("[data-view]")) {
    tab.ariaPressed = String(tab.dataset.view === view);
  }
  $("[data-view='cellar'] .count").textContent = String(
    totalBottles(state, wines),
  );
  $("[data-view='archive'] .count").textContent = String(
    winesOf("archive", wines, state).length,
  );
  for (const button of $$("[data-type]")) {
    const name = button.dataset.type as Type;
    button.ariaPressed = String(name === type);
    $(".count", button).textContent = String(countOf(view, name, all, state));
  }
  $(".found").textContent = isSearching() ? t.filters.found(shown.length) : "";
  dialog.render();
}

function readHash() {
  const name = location.hash.slice(1);
  view = VIEWS.find((known) => known === name) ?? "cellar";
  $<HTMLAnchorElement>("[data-component='language']").hash = location.hash;
  render();
}

$$("[data-component='bottle-card']").forEach(setUpCard);
if (isOwner) {
  setUpShareDialog();
}

for (const tab of $$("[data-view]")) {
  tab.onclick = () => {
    history.replaceState(null, "", `#${tab.dataset.view}`);
    readHash();
    scrollTo(0, 0);
  };
}
addEventListener("hashchange", readHash);
for (const button of $$("[data-type]")) {
  button.onclick = () => {
    type = button.dataset.type as Type;
    render();
  };
}

readHash();
document.body.dataset.ready = "";

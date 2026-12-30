import { lang } from "../../i18n/client";
import { drawBottle } from "../Bottle/draw";
import { loadFront } from "../Bottle/labels";
import { keepDrawn } from "../Bottle/redraw";
import { $, $$ } from "../Cellar/dom";
import type { CellarState, Wine } from "../Cellar/types";
import { bottlesLeft } from "../Cellar/views";

let loading: Promise<Map<Wine, HTMLButtonElement>> | undefined;

/**
 * Load the map from the server, once.
 *
 * @param wines all wines
 * @param onOpen what to do when someone picks a bottle
 * @returns the button of every wine
 */
export function loadMap(wines: Wine[], onOpen: (wine: Wine) => void) {
  if (!loading) {
    loading = buildMap(wines, onOpen).catch((error: unknown) => {
      loading = undefined;
      throw error;
    });
  }
  return loading;
}

async function buildMap(wines: Wine[], onOpen: (wine: Wine) => void) {
  const response = await fetch(`/${lang}/map`);
  if (!response.ok) {
    throw new Error(`The map answered ${response.status}`);
  }
  const root = $("[data-component='cellar-map']");
  root.innerHTML = await response.text();

  const buttons = new Map<Wine, HTMLButtonElement>();
  for (const button of $$<HTMLButtonElement>(".map-bottle", root)) {
    const wine = wines.find(({ id }) => id === Number(button.dataset.wine));
    if (!wine) {
      continue;
    }
    buttons.set(wine, button);
    button.onclick = () => onOpen(wine);
    void loadFront(wine).then(() => {
      const canvas = $<HTMLCanvasElement>("canvas", button);
      keepDrawn(canvas, () => drawBottle(canvas, wine));
      button.classList.add("--drawn");
    });
  }
  const scroller = $(".scroller", root);
  // On a narrow screen, start at the middle of Europe.
  scroller.scrollLeft = (scroller.scrollWidth - scroller.clientWidth) * 0.55;
  return buttons;
}

/**
 * Show only the given wines, with their counts.
 *
 * @param buttons the button of every wine
 * @param shown the wines to show
 * @param state the bottles
 */
export function updateMap(
  buttons: Map<Wine, HTMLButtonElement>,
  shown: Wine[],
  state: CellarState,
) {
  for (const [wine, button] of buttons) {
    const count = bottlesLeft(state, wine);
    button.hidden = !shown.includes(wine);
    const badge = $(".count", button);
    badge.hidden = count < 2;
    badge.textContent = `×${count}`;
  }
  for (const marker of $$(".marker")) {
    marker.hidden = !marker.querySelector(".map-bottle:not([hidden])");
  }
}

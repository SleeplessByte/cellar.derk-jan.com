import type { Wine } from "../Cellar/types";

export const SIDES = ["front", "back", "neck"] as const;
type Side = (typeof SIDES)[number];

const downloads = new Map<string, Promise<void>>();
const images = new Map<string, HTMLImageElement>();

/**
 * Load a label image.
 *
 * Without the image, the bottle is drawn without that label.
 *
 * @param wine the wine
 * @param side the side of the bottle
 * @returns when the image is there, or cannot be loaded
 */
export function loadLabel(wine: Wine, side: Side) {
  const name = wine.labels[side]?.image;
  if (!name) {
    return Promise.resolve();
  }
  let download = downloads.get(name);
  if (!download) {
    download = new Promise((resolve) => {
      const image = new Image();
      image.onload = () => {
        images.set(name, image);
        resolve();
      };
      image.onerror = () => resolve();
      image.src = `/labels/${name}`;
    });
    downloads.set(name, download);
  }
  return download;
}

export const loadFront = (wine: Wine) =>
  Promise.all([loadLabel(wine, "front"), loadLabel(wine, "neck")]);

export function labelImage(wine: Wine, side: Side) {
  const name = wine.labels[side]?.image;
  return name ? images.get(name) : undefined;
}

const SETTLE = 150;

const drawings = new Map<Element, () => void>();
const waiting = new Set<Element>();
let width = innerWidth;
let timer = 0;

function redraw() {
  width = innerWidth;
  for (const canvas of waiting) {
    drawings.get(canvas)?.();
  }
  waiting.clear();
}

const observer = new ResizeObserver((entries) => {
  for (const { target } of entries) {
    waiting.add(target);
  }
  clearTimeout(timer);
  if (width === innerWidth) {
    // Before the browser paints, so that nobody sees a stretched bottle.
    redraw();
  } else {
    // While someone drags the edge of the window, drawing would be too slow.
    timer = window.setTimeout(redraw, SETTLE);
  }
});

/**
 * Draw a bottle, and draw it again whenever its canvas gets another size.
 *
 * @param canvas the canvas
 * @param draw draws the bottle
 */
export function keepDrawn(canvas: HTMLCanvasElement, draw: () => void) {
  drawings.set(canvas, draw);
  observer.observe(canvas);
}

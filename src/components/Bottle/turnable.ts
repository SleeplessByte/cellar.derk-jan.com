import type { Wine } from "../Cellar/types";
import { drawBottle } from "./draw";

const FULL_TURN = 2 * Math.PI;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

interface Options {
  footer?: number;
  onSide?: (side: "front" | "back") => void;
  /** Whether the bottle also follows a mouse that only hovers. */
  peek?: boolean;
}

export type Turner = ReturnType<typeof makeTurnable>;

/**
 * Let people turn the bottle in a canvas by dragging.
 *
 * @param canvas the canvas
 * @param getWine gives the wine to draw
 * @param options the behaviour, and what to call when another side faces us
 * @returns the controls
 */
export function makeTurnable(
  canvas: HTMLCanvasElement,
  getWine: () => Wine,
  { footer, onSide, peek = false }: Options = {},
) {
  let angle = 0;
  let speed = 0;
  let targetAngle: number | null = null;
  let zoom = 0;
  let targetZoom = 0;
  let lastX = 0;
  let isDragging = false;
  let dragged = 0;
  let frame = 0;

  function draw() {
    drawBottle(canvas, getWine(), { angle, zoom, footer });
    onSide?.(Math.cos(angle) < 0 ? "back" : "front");
  }

  function animate() {
    if (!frame) {
      frame = requestAnimationFrame(step);
    }
  }

  function step() {
    frame = 0;
    if (targetAngle !== null) {
      angle += (targetAngle - angle) * 0.13;
      if (Math.abs(targetAngle - angle) < 0.003) {
        angle = targetAngle;
        targetAngle = null;
      }
    } else if (!isDragging) {
      angle += speed;
      speed *= 0.94;
    }
    zoom += (targetZoom - zoom) * 0.16;
    if (Math.abs(targetZoom - zoom) < 0.004) {
      zoom = targetZoom;
    }
    draw();
    const isTurning = !isDragging && Math.abs(speed) > 0.002;
    if (targetAngle !== null || zoom !== targetZoom || isTurning) {
      animate();
    }
  }

  function settle() {
    if (!reducedMotion.matches) {
      animate();
      return;
    }
    angle = targetAngle ?? angle;
    targetAngle = null;
    zoom = targetZoom;
    draw();
  }

  function turnTo(target: number) {
    speed = 0;
    // The nearest of the turns that show the same side.
    targetAngle = target + Math.round((angle - target) / FULL_TURN) * FULL_TURN;
    settle();
  }

  canvas.addEventListener("pointerdown", (event) => {
    isDragging = true;
    dragged = 0;
    speed = 0;
    targetAngle = null;
    lastX = event.clientX;
    if (event.pointerType === "mouse" || zoom) {
      canvas.setPointerCapture(event.pointerId);
    }
  });
  canvas.addEventListener("pointermove", (event) => {
    if (isDragging) {
      const distance = event.clientX - lastX;
      lastX = event.clientX;
      dragged += Math.abs(distance);
      speed = distance * (zoom ? 0.006 : 0.011);
      angle += speed;
      animate();
    } else if (
      peek &&
      event.pointerType === "mouse" &&
      !reducedMotion.matches
    ) {
      const box = canvas.getBoundingClientRect();
      targetAngle = ((event.clientX - box.left) / box.width - 0.5) * 1.5;
      animate();
    }
  });
  for (const type of [
    "pointerup",
    "pointercancel",
    "lostpointercapture",
  ] as const) {
    canvas.addEventListener(type, () => {
      if (!isDragging) {
        return;
      }
      isDragging = false;
      if (reducedMotion.matches) {
        speed = 0;
      }
      animate();
    });
  }
  if (peek) {
    canvas.addEventListener("pointerleave", () => {
      if (!isDragging) {
        turnTo(0);
      }
    });
  }

  return {
    draw,
    turnTo,
    turnBy: (amount: number) => turnTo((targetAngle ?? angle) + amount),
    zoomTo(target: number) {
      targetZoom = target;
      settle();
    },
    /** Start over with a new wine, which swings into view. */
    reset() {
      zoom = 0;
      targetZoom = 0;
      angle = reducedMotion.matches ? 0 : -0.9;
      turnTo(0);
    },
    /** A drag also ends in a click. */
    wasDragged: () => dragged > 6,
  };
}

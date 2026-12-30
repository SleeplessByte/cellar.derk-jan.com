import { Vector3 } from "three";
import type { Wine } from "../Cellar/types";
import { labelImage } from "./labels";
import { getModel } from "./model";
import { studio } from "./studio";

const PIXEL_RATIO = 2;
const TILT = (8 * Math.PI) / 180;
const FRAME_HEIGHT = 36;
const FRAME_CENTRE = FRAME_HEIGHT * 0.452;
const UP = new Vector3(0, 1, 0);

interface Pose {
  /** The turn in radians. */
  angle?: number;
  /** From 0 for the whole bottle to 1 for the label that faces us. */
  zoom?: number;
  /** The pixels to keep free at the bottom. */
  footer?: number;
}

const mix = (from: number, to: number, amount: number) =>
  from + (to - from) * amount;

/**
 * Draw a wine as a 3D bottle.
 *
 * One hidden WebGL renderer copies its picture into any canvas, because
 * browsers allow only a few WebGL contexts on a page.
 *
 * @param canvas where to draw
 * @param wine the wine
 * @param pose how the bottle stands
 */
export function drawBottle(
  canvas: HTMLCanvasElement,
  wine: Wine,
  { angle = 0, zoom = 0, footer = 0 }: Pose = {},
) {
  const width = Math.round(canvas.clientWidth * PIXEL_RATIO);
  const height = Math.round(canvas.clientHeight * PIXEL_RATIO);
  if (!width || !height) {
    return;
  }
  if (canvas.width !== width || canvas.height !== height) {
    Object.assign(canvas, { width, height });
  }
  const context = canvas.getContext("2d")!;
  context.clearRect(0, 0, width, height);
  if (!studio) {
    drawFlatLabel(context, wine);
    return;
  }

  const { renderer, scene, camera } = studio;
  const { domElement } = renderer;
  if (domElement.width !== width || domElement.height !== height) {
    renderer.setSize(width, height, false);
  }

  const model = getModel(studio, wine);
  const { group, shadow } = model;
  const size = group.scale.x;
  const label = (Math.cos(angle) < 0 ? model.back : model.front) ?? {
    height: 9,
    centre: 9,
  };
  const stretch = height / (height - footer * PIXEL_RATIO);
  const wholeView = FRAME_HEIGHT * stretch;
  const labelView = Math.max(
    (label.height + 1.2) * size * stretch,
    (9 * size * height) / width,
  );
  const view = mix(wholeView, labelView, zoom);
  const wholeCentre = FRAME_CENTRE - (FRAME_HEIGHT * (stretch - 1)) / 2;
  const labelCentre = label.centre * size - (labelView * (1 - 1 / stretch)) / 2;
  const centre = mix(wholeCentre, labelCentre, zoom);
  const tilt = TILT * (1 - zoom * 0.75);
  const distance = view / 2 / Math.tan((camera.fov / 2) * (Math.PI / 180));
  camera.aspect = width / height;
  camera.position.set(
    0,
    centre + distance * Math.sin(tilt),
    distance * Math.cos(tilt),
  );
  camera.lookAt(0, centre, 0);
  camera.updateProjectionMatrix();

  group.rotation.y = angle;
  // The shadow belongs to the group, but must not turn with the bottle.
  shadow.rotation.z = -angle;
  shadow.position.set(0.5, 0.01, 0.3).applyAxisAngle(UP, -angle);

  scene.add(group);
  renderer.render(scene, camera);
  scene.remove(group);
  context.drawImage(domElement, 0, 0);
}

function drawFlatLabel(context: CanvasRenderingContext2D, wine: Wine) {
  const image = labelImage(wine, "front");
  if (!image) {
    return;
  }
  const { width, height } = context.canvas;
  const scale = Math.min(
    (width * 0.8) / image.width,
    (height * 0.7) / image.height,
  );
  const [w, h] = [image.width * scale, image.height * scale];
  context.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
}

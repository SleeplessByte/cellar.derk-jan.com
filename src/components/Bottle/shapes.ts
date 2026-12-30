import type { Path } from "three";

/**
 * Draw the rounded lip that closes a neck.
 *
 * @param path the profile of the bottle so far
 * @param radius the radius of the neck
 * @param height the height of the bottle
 */
function lip(path: Path, radius: number, height: number) {
  path.lineTo(radius - 0.02, height - 1.45);
  path.bezierCurveTo(
    radius,
    height - 1.2,
    radius + 0.15,
    height - 1.25,
    radius + 0.15,
    height - 1.05,
  );
  path.lineTo(radius + 0.15, height - 0.5);
  path.bezierCurveTo(
    radius + 0.15,
    height - 0.16,
    radius,
    height,
    radius - 0.22,
    height,
  );
  path.lineTo(0, height);
}

// Sizes are in centimetres. straight: where the side stops being vertical;
// capsule: where it starts; fill: the level of the wine; outline: the profile
// above the body.
export const SHAPES = {
  bordeaux: {
    radius: 3.75,
    straight: 18.6,
    capsule: 23.4,
    fill: 23,
    outline: (path: Path) => {
      path.lineTo(3.75, 18.4);
      path.bezierCurveTo(3.75, 20.9, 3.05, 21.5, 2.3, 22.1);
      path.bezierCurveTo(1.7, 22.6, 1.45, 23.1, 1.42, 24.4);
      lip(path, 1.38, 30);
    },
  },
  burgundy: {
    radius: 4.05,
    straight: 14.4,
    capsule: 23.6,
    fill: 22.4,
    outline: (path: Path) => {
      path.lineTo(4.05, 14.2);
      path.bezierCurveTo(4.05, 17.6, 2.7, 19.3, 2.05, 21.2);
      path.bezierCurveTo(1.65, 22.4, 1.46, 23.6, 1.42, 25);
      lip(path, 1.38, 29.8);
    },
  },
  flute: {
    radius: 3.6,
    straight: 14.4,
    capsule: 26.6,
    fill: 26,
    outline: (path: Path) => {
      path.lineTo(3.6, 14);
      path.bezierCurveTo(3.6, 18.2, 2.45, 21, 1.95, 23.6);
      path.bezierCurveTo(1.6, 25.4, 1.42, 26.8, 1.38, 28);
      lip(path, 1.35, 33);
    },
  },
  sparkling: {
    radius: 4.35,
    straight: 14.4,
    capsule: 20.6,
    fill: 20,
    outline: (path: Path) => {
      path.lineTo(4.35, 14.2);
      path.bezierCurveTo(4.35, 17.6, 2.95, 19.2, 2.3, 21.3);
      path.bezierCurveTo(1.85, 22.8, 1.62, 24, 1.58, 25.6);
      path.lineTo(1.58, 27.1);
      path.bezierCurveTo(1.9, 27.3, 1.95, 27.9, 1.72, 28.2);
      path.bezierCurveTo(1.55, 28.5, 1.95, 28.8, 2, 29.6);
      path.bezierCurveTo(2.02, 30.6, 1.2, 31.1, 0, 31.1);
    },
  },
  port: {
    radius: 3.85,
    straight: 17.6,
    capsule: 21,
    fill: 20.6,
    outline: (path: Path) => {
      path.lineTo(3.85, 17.3);
      path.bezierCurveTo(3.85, 19.3, 2.9, 19.9, 2.1, 20.3);
      path.bezierCurveTo(1.7, 20.5, 1.6, 20.9, 1.6, 21.6);
      path.bezierCurveTo(1.85, 23, 1.75, 24.6, 1.58, 25.6);
      path.lineTo(1.75, 25.7);
      path.lineTo(1.75, 27.8);
      path.bezierCurveTo(1.75, 28.1, 1.6, 28.2, 1.45, 28.2);
      path.lineTo(0, 28.2);
    },
  },
};

/**
 * Draw the right half of a bottle, from the middle of its bottom to its top.
 *
 * @param path receives the profile
 * @param shape one of the shapes
 */
export function drawProfile(
  path: Path,
  { radius, outline }: (typeof SHAPES)[keyof typeof SHAPES],
) {
  path.moveTo(0, 0.5);
  path.bezierCurveTo(radius * 0.5, 0.45, radius * 0.68, 0.02, radius * 0.8, 0);
  path.bezierCurveTo(radius * 0.95, 0, radius, 0.3, radius, 1);
  outline(path);
}

// tint is the light that comes through; edge, core and head say how much of it shows
// at the outline, in the middle and above the wine
export const GLASS = {
  green: { base: "#070a07", tint: "#4b7a3a", edge: 0.36, core: 0, head: 0.42 },
  brown: { base: "#0c0704", tint: "#8a4a17", edge: 0.5, core: 0.03, head: 0.4 },
  olive: { base: "#0d0c05", tint: "#8f7d2a", edge: 0.5, core: 0.1, head: 0.5 },
  gold: { base: "#141003", tint: "#b8931f", edge: 0.7, core: 0.3, head: 0.5 },
  black: { base: "#040404", tint: "#28301f", edge: 0.2, core: 0, head: 0.1 },
  satin: {
    base: "#0c0b0b",
    tint: "#3a3230",
    edge: 0.16,
    core: 0.02,
    head: 0.02,
    roughness: 0.46,
    shine: 1.5,
  },
};

export const FINISH = {
  foil: {
    roughness: 0.34,
    metalness: 0.62,
    envMapIntensity: 1.5,
    thickness: 0.07,
  },
  matte: {
    roughness: 0.5,
    metalness: 0,
    envMapIntensity: 1.1,
    thickness: 0.07,
  },
  wax: {
    roughness: 0.3,
    metalness: 0,
    clearcoat: 0.6,
    envMapIntensity: 1.1,
    thickness: 0.13,
  },
};

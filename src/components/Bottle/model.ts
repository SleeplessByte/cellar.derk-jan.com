import * as THREE from "three";
import type { Wine } from "../Cellar/types";
import { labelImage, SIDES } from "./labels";
import { drawProfile, FINISH, GLASS, SHAPES } from "./shapes";
import type { studio } from "./studio";

const HALF_BOTTLE_SCALE = 0.8;
const MODELS_KEPT = 8;

type Studio = NonNullable<typeof studio>;

interface Model {
  group: THREE.Group;
  shadow: THREE.Mesh;
  loaded: string;
  front?: { height: number; centre: number };
  back?: { height: number; centre: number };
}

interface Glow {
  tint: string;
  edge: number;
  core: number;
  head: number;
  fill: number;
}

/** By the id of the wine, the least recently used first. */
const models = new Map<number, Model>();
const linear = (hex: string) => new THREE.Color(hex).convertSRGBToLinear();

/**
 * Add the light that shines through glass.
 *
 * It is strongest at the outline and above the wine.
 *
 * @param material the glass, or the wine behind clear glass
 * @param glow the colour of the light, and how much of it shows where
 * @returns the material
 */
function addGlow(
  material: THREE.MeshStandardMaterial,
  { tint, edge, core, head, fill }: Glow,
) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.glowTint = { value: linear(tint) };
    shader.uniforms.glow = { value: new THREE.Vector4(edge, core, head, fill) };
    shader.vertexShader = `varying float vHeight;
${shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvHeight = position.y;")}`;
    shader.fragmentShader = `varying float vHeight; uniform vec3 glowTint; uniform vec4 glow;
${shader.fragmentShader.replace(
  "#include <emissivemap_fragment>",
  `#include <emissivemap_fragment>
  float facing = clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0., 1.);
  float rim = pow(1. - facing, 2.2);
  float aboveWine = smoothstep(glow.w - .25, glow.w + .25, vHeight);
  float strength = glow.x * rim + glow.y * (.6 + .4 * facing) + glow.z * aboveWine * (.35 + .65 * rim);
  totalEmissiveRadiance += glowTint * strength * (.55 + .45 * smoothstep(0., 24., vHeight));`,
)}`;
  };
  material.customProgramCacheKey = () => "glow";
  return material;
}

/**
 * Give the 3D model of a wine, and keep the last few.
 *
 * A label that loads later needs a new model.
 *
 * @param studio where the model will stand
 * @param wine the wine
 * @returns the model
 */
export function getModel(studio: Studio, wine: Wine) {
  const loaded = SIDES.filter((side) => labelImage(wine, side)).join();
  let model = models.get(wine.id);
  if (model?.loaded !== loaded) {
    if (model) {
      dispose(studio, model);
    }
    model = buildModel(studio, wine, loaded);
  }
  models.delete(wine.id);
  models.set(wine.id, model);
  if (models.size > MODELS_KEPT) {
    const [[oldest, unused]] = models;
    dispose(studio, unused);
    models.delete(oldest);
  }
  return model;
}

function dispose(studio: Studio, { group }: Model) {
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) {
      return;
    }
    const { geometry, material } = object as THREE.Mesh<
      THREE.BufferGeometry,
      THREE.MeshStandardMaterial | THREE.MeshBasicMaterial
    >;
    geometry.dispose();
    if (material.map !== studio.shadow) {
      material.map?.dispose();
    }
    material.dispose();
  });
}

function buildModel(studio: Studio, wine: Wine, loaded: string): Model {
  const { look, labels } = wine;
  const shape = SHAPES[look.shape];
  const { radius } = shape;
  const group = new THREE.Group();
  const point = (x: number, y: number) => new THREE.Vector2(x, y);
  const spin = (points: THREE.Vector2[]) => new THREE.LatheGeometry(points, 96);
  const add = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    order: number,
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = order;
    group.add(mesh);
    return mesh;
  };

  const path = new THREE.Path();
  drawProfile(path, shape);
  const profile = path.getSpacedPoints(260);

  if (look.glass === "clear") {
    const wineColour = look.wine ?? "#a30f2d";
    const wineProfile = profile
      .filter(({ y }) => y < shape.fill)
      .map(({ x, y }) => point(Math.max(0, x - 0.16), y + 0.12));
    wineProfile.push(point(0, wineProfile[wineProfile.length - 1].y));
    const liquid = new THREE.MeshStandardMaterial({
      color: linear(wineColour).multiplyScalar(0.25),
      roughness: 0.35,
      side: THREE.DoubleSide,
      envMapIntensity: 0.3,
    });
    add(
      spin(wineProfile),
      addGlow(liquid, {
        tint: wineColour,
        edge: 0.55,
        core: 0.62,
        head: 0,
        fill: 99,
      }),
      0,
    );
    const shell = new THREE.MeshPhysicalMaterial({
      color: linear("#fff").multiplyScalar(0.12),
      roughness: 0.04,
      transparent: true,
      opacity: 0.17,
      depthWrite: false,
      envMapIntensity: 3.4,
    });
    add(spin(profile), shell, 2);
  } else {
    const glass: Omit<Glow, "fill"> & {
      base: string;
      roughness?: number;
      shine?: number;
    } = GLASS[look.glass];
    const material = new THREE.MeshPhysicalMaterial({
      color: linear(glass.base),
      roughness: glass.roughness ?? 0.05,
      reflectivity: 0.55,
      side: THREE.DoubleSide,
      envMapIntensity: glass.shine ?? 1,
    });
    add(spin(profile), addGlow(material, { ...glass, fill: shape.fill }), 1);
  }

  const { thickness, ...finish } = FINISH[look.finish];
  const covered = profile.filter(({ y }) => y >= shape.capsule);
  const capsuleProfile = [
    point(covered[0].x, shape.capsule - 0.02),
    point(covered[0].x + thickness * 0.8, shape.capsule),
    ...covered.map(({ x, y }) =>
      point(x ? x + thickness : 0, x < 1.3 ? y + thickness : y),
    ),
  ];
  const capsuleColour = { color: linear(look.capsule), side: THREE.DoubleSide };
  add(
    spin(capsuleProfile),
    new THREE.MeshPhysicalMaterial({ ...capsuleColour, ...finish }),
    1,
  );
  if (look.shape === "sparkling") {
    const collar = profile.filter(
      ({ y }) => y >= shape.capsule - 0.05 && y <= shape.capsule + 0.32,
    );
    const gold = new THREE.MeshStandardMaterial({
      color: linear("#d9b566"),
      metalness: 0.75,
      roughness: 0.3,
      side: THREE.DoubleSide,
      envMapIntensity: 1.6,
    });
    add(spin(collar.map(({ x, y }) => point(x + 0.1, y))), gold, 2);
  }

  const addLabel = (
    image: HTMLImageElement,
    geometry: THREE.BufferGeometry,
    centre: number,
  ) => {
    const map = new THREE.Texture(image);
    map.encoding = THREE.sRGBEncoding;
    map.anisotropy = 16;
    map.needsUpdate = true;
    const paper = {
      map,
      roughness: 0.62,
      envMapIntensity: 0.42,
      transparent: true,
      alphaTest: 0.03,
    };
    add(geometry, new THREE.MeshStandardMaterial(paper), 3).position.y = centre;
  };
  const placed: Pick<Model, "front" | "back"> = {};
  for (const side of ["front", "back"] as const) {
    const label = labels[side];
    const image = labelImage(wine, side);
    if (!label || !image) {
      continue;
    }
    const facing = side === "front" ? 0 : Math.PI;
    // A label taller than the straight side shrinks to fit it.
    const scale = Math.min(1, (shape.straight - 1.1) / label.height);
    const height = label.height * scale;
    const arc = label.arc * scale;
    const centre = Math.min(
      shape.straight - height / 2,
      Math.max(1 + height / 2, label.centre),
    );
    const geometry = new THREE.CylinderGeometry(
      radius + 0.03,
      radius + 0.03,
      height,
      96,
      1,
      true,
      facing - arc / 2,
      arc,
    );
    addLabel(image, geometry, centre);
    placed[side] = { height, centre };
  }
  const neckImage = labelImage(wine, "neck");
  if (neckImage && labels.neck) {
    const { bottom, top, arc, gap } = labels.neck;
    addLabel(
      neckImage,
      wrapAround(profile, bottom, top, arc, gap),
      (bottom + top) / 2,
    );
  }

  const shadowMaterial = new THREE.MeshBasicMaterial({
    map: studio.shadow,
    transparent: true,
    depthWrite: false,
  });
  const shadow = add(
    new THREE.PlaneGeometry(radius * 3.05, radius * 2.9),
    shadowMaterial,
    -1,
  );
  shadow.rotation.x = -Math.PI / 2;

  if (wine.size < 700) {
    group.scale.setScalar(HALF_BOTTLE_SCALE);
  }
  return { group, shadow, loaded, ...placed };
}

/**
 * Bend a label round the neck, so that it follows the curve of the glass.
 *
 * @param profile the profile of the bottle
 * @param bottom the height where the label starts
 * @param top the height where it ends
 * @param arc how far it goes round, in radians
 * @param gap the space between the label and the glass
 * @returns the bent label
 */
function wrapAround(
  profile: THREE.Vector2[],
  bottom: number,
  top: number,
  arc: number,
  gap: number,
) {
  const geometry = new THREE.CylinderGeometry(
    1,
    1,
    top - bottom,
    72,
    28,
    true,
    -arc / 2,
    arc,
  );
  const positions = geometry.attributes.position;
  const outside = profile.filter(({ y }) => y > 0.5);
  for (let i = 0; i < positions.count; i++) {
    const height = positions.getY(i) + (bottom + top) / 2;
    const radius = outside.filter(({ y }) => y <= height).at(-1)!.x + gap;
    positions.setX(i, positions.getX(i) * radius);
    positions.setZ(i, positions.getZ(i) * radius);
  }
  geometry.computeVertexNormals();
  return geometry;
}

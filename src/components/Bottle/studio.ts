import * as THREE from "three";

const FIELD_OF_VIEW = 13;

export const studio = createStudio();

function createStudio() {
  try {
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    renderer.outputEncoding = THREE.sRGBEncoding;
    const scene = new THREE.Scene();
    scene.environment = new THREE.PMREMGenerator(renderer).fromScene(
      createLightRoom(),
      0.004,
    ).texture;
    const key = new THREE.DirectionalLight("#fff6ee", 0.56);
    key.position.set(-34, 34, 70);
    scene.add(key, new THREE.AmbientLight("#fff", 0.46));
    return {
      renderer,
      scene,
      camera: new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 10, 400),
      shadow: createShadow(),
    };
  } catch {
    // Without WebGL, the page shows flat labels.
    return null;
  }
}

/**
 * Build the room that the glass reflects.
 *
 * It has a tall window on the left, a strip on the right, and two dim lights
 * behind the bottle, which show its outline.
 *
 * @returns the room
 */
function createLightRoom() {
  const room = new THREE.Scene();
  const addLight = (
    [x, y, z]: [number, number, number],
    [width, height]: [number, number],
    strength: number,
    colour: string,
  ) => {
    const material = new THREE.MeshBasicMaterial({
      map: softRectangle(0.5, 0.25),
      color: new THREE.Color(colour).multiplyScalar(strength),
      side: THREE.DoubleSide,
    });
    const light = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      material,
    );
    light.position.set(x, y, z);
    light.lookAt(0, y * 0.4, 0);
    room.add(light);
  };
  // A sphere, because three 0.128 misreads a dark scene.background here.
  const dark = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.012, 0.006, 0.007),
    side: THREE.BackSide,
  });
  room.add(new THREE.Mesh(new THREE.SphereGeometry(60, 24, 16), dark));
  addLight([-9, 1.5, 6], [6, 14], 5.5, "#fff3ea");
  addLight([9.5, 1, 3.4], [2.6, 14], 3.2, "#ffe6d8");
  addLight([-8, 1, -7], [4, 14], 1.5, "#ff9c8c");
  addLight([8, 1, -7], [4, 14], 1.7, "#ff9c8c");
  return room;
}

/**
 * Draw a white rectangle that fades to black at its edges.
 *
 * @param fadeX the share of the width that fades
 * @param fadeY the share of the height that fades
 * @returns the texture
 */
function softRectangle(fadeX: number, fadeY: number) {
  const size = 128;
  const context = createContext(size);
  const pixels = context.createImageData(size, size);
  const ramp = (position: number, fade: number) => {
    const t = Math.min(1, Math.min(position, 1 - position) / fade);
    return t * t * (3 - 2 * t);
  };
  for (let i = 0; i < size * size; i++) {
    const x = ((i % size) + 0.5) / size;
    const y = (Math.floor(i / size) + 0.5) / size;
    const value = 255 * ramp(x, fadeX) * ramp(y, fadeY);
    pixels.data.set([value, value, value, 255], i * 4);
  }
  context.putImageData(pixels, 0, 0);
  return new THREE.CanvasTexture(context.canvas);
}

function createShadow() {
  const context = createContext(128);
  const gradient = context.createRadialGradient(64, 64, 20, 64, 64, 64);
  gradient.addColorStop(0, "rgba(14,2,5,.95)");
  gradient.addColorStop(0.45, "rgba(14,2,5,.6)");
  gradient.addColorStop(1, "rgba(14,2,5,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(context.canvas);
}

function createContext(size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  return canvas.getContext("2d")!;
}

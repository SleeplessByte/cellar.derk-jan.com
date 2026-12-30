# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "opencv-python-headless", "pillow"]
# ///
"""Cuts the labels out of the bottle photos: flattens the curve, evens out the light, saves WebP.

Usage: pnpm data:labels [12f 12b ...]     (no names: all of them)

Reads photos/<label>.jpg and labels.json in the private folder that CELLAR_DATA names;
writes labels/ and label_sizes.json there.
A label is named by wine ID and side: f (front), b (back) or n (neck).

labels.json, in pixels of the photo:
  corners  top left, top right, bottom right, bottom left of the label
  peaks    highest point of the top edge and lowest point of the bottom edge
  bottle   left and right edge of the glass beside the label, and the height of its base
  paper    white, coloured, dark, print (white ink straight on glass) or cutout (odd shape)
Optional:
  photo    the photo to use, when it is not the one with the name of the label
  rotate   the photo lies on its side
  outline  the shape of a cutout
  evenness how strongly to even out the light, 0 to 1 (foil loses its shine at 1)
  shadow   [from, from]: lift a hard shadow, and flatten the paper, below these heights (0 to 1)
  ink      [darkest, range]: brightness that counts as print; without it, judged by the surroundings
  solid    [top, left, right]: white box in the print, such as a barcode
"""

import json
import os
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

DATA = Path(os.environ["CELLAR_DATA"])
RADIUS = {
    "bordeaux": 3.75,
    "burgundy": 4.05,
    "flute": 3.6,
    "sparkling": 4.35,
    "port": 3.85,
}  # cm, as in src/components/Bottle/shapes.ts
HEIGHT = {"f": 900, "b": 765, "n": 420}  # pixels
WARM_LIGHT = np.array([1.13, 1.02, 1.0], np.float32)  # undoes the yellow room light (blue, green, red)
PAPER_WHITE = np.array([0.76, 0.80, 0.82])  # linear
PRINT_COLOUR = (226, 230, 232)
SMALL = 160  # light is measured on a copy this many pixels high


def to_linear(x):
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)


def to_srgb(x):
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.clip(x, 0, None) ** (1 / 2.4) - 0.055)


def smoothstep(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def blur(image, sigma):
    return cv2.GaussianBlur(image, (0, 0), sigma, borderType=cv2.BORDER_REFLECT)


def flatten(photo, spec, height):
    """Unrolls the label from the glass. Returns the picture, its mask and its size in bottle radii."""
    corners = [np.array(corner, float) for corner in spec["corners"]]
    top_left, top_right, bottom_right, bottom_left = corners
    top_peak, bottom_peak = spec["peaks"]
    left, right, base = spec["bottle"]
    centre, radius = (left + right) / 2, (right - left) / 2
    sides = np.array([top_left[0] + bottom_left[0], top_right[0] + bottom_right[0]]) / 2
    start, end = np.arcsin(np.clip((sides - centre) / radius, -0.955, 0.955))
    side_height = (bottom_left[1] + bottom_right[1] - top_left[1] - top_right[1]) / 2
    label_height = (bottom_peak - top_peak + side_height) / 2

    width = round(height * radius * (end - start) / label_height)
    angle = start + (np.arange(width) + 0.5) / width * (end - start)
    across = (np.sin(angle) - np.sin(start)) / (np.sin(end) - np.sin(start))
    # how far the edge bulges beyond a straight line between the corners, 0 to 1
    bulge = np.cos(angle) - (np.cos(start) + (np.cos(end) - np.cos(start)) * across)
    bulge /= bulge.max()
    peak = across[bulge.argmax()]
    top = top_left + (top_right - top_left) * across[:, None]
    bottom = bottom_left + (bottom_right - bottom_left) * across[:, None]
    top[:, 1] += (top_peak - top_left[1] - (top_right[1] - top_left[1]) * peak) * bulge
    bottom[:, 1] += (bottom_peak - bottom_left[1] - (bottom_right[1] - bottom_left[1]) * peak) * bulge

    down = (0.012 + 0.976 * (np.arange(height) + 0.5) / height)[:, None]  # stay just inside the edge
    x, y = ((top[:, axis] * (1 - down) + bottom[:, axis] * down).astype(np.float32) for axis in (0, 1))
    picture = cv2.remap(photo, x, y, cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE)
    mask = None
    if "outline" in spec:
        shape = np.zeros(photo.shape[:2], np.uint8)
        cv2.fillPoly(shape, [np.array(spec["outline"], np.int32)], 255, cv2.LINE_AA)
        mask = cv2.remap(shape, x, y, cv2.INTER_LINEAR)
    size = {
        "height": label_height / radius,
        "centre": (base - (top_peak + bottom_peak) / 2) / radius,
        "arc": end - start,
    }
    return picture, mask, size


def correct_exposure(picture):
    picture = picture.astype(np.float32) * WARM_LIGHT
    gain = np.clip(246 / np.percentile(picture.max(2), 98.5), 1, 1.75)
    return np.clip(picture * gain, 0, 255)


def even_paper(x, evenness, white):
    """Finds the bare paper, estimates the light falling on it and divides that out."""
    height, width = x.shape[:2]
    small = cv2.resize(x, (max(8, width * SMALL // height), SMALL), interpolation=cv2.INTER_AREA)
    light = small.mean(2)
    lab = cv2.cvtColor((to_srgb(small) * 255).clip(0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
    nearby = cv2.dilate(blur(light, 1.2), np.ones((31, 31)))
    hue = np.median(lab[light > np.percentile(light, 45)][:, 1:], axis=0)
    same_hue = np.abs(lab[:, :, 1:] - hue).max(2) < (13 if white else 22)
    paper = ((light > nearby * 0.8) & same_hue).astype(np.float32)

    weight = blur(paper, 15) + 0.002 * paper.mean()
    lit = np.dstack([blur(small[:, :, c] * paper, 15) / weight for c in range(3)]).mean(2)
    usual = np.percentile(lit, 60)
    gain = (usual / np.maximum(lit, usual * 0.18)) ** evenness
    x = x * np.clip(cv2.resize(gain, (width, height), interpolation=cv2.INTER_CUBIC), 0.55, 4)[:, :, None]
    if not white:
        return x * np.clip(0.9 / np.percentile(x.max(2), 97), 0.8, 1.6)
    seen = np.median(cv2.resize(x, small.shape[1::-1], interpolation=cv2.INTER_AREA)[paper > 0.5], axis=0)
    return x * (PAPER_WHITE / seen * 0.85 + PAPER_WHITE.mean() / seen.mean() * 0.15)


def clear_haze(x):
    """Takes the grey veil of reflected light off dark paper and brightens the print."""
    height, width = x.shape[:2]
    small = cv2.resize(x, (max(8, width * SMALL // height), SMALL), interpolation=cv2.INTER_AREA)
    veil = np.dstack([blur(cv2.erode(blur(small[:, :, c], 0.8), np.ones((9, 9))), 12) for c in range(3)])
    x = np.clip(x - cv2.resize(veil, (width, height), interpolation=cv2.INTER_CUBIC) * 0.8, 0, None)
    return x * np.clip(0.85 / np.percentile(x.max(2), 99.3), 0.9, 2.6) + 0.006


def remove_shadow(y, lift_from, flatten_from):
    """Removes the hard shadow of a phone from plain paper; the print stays."""
    height, width = y.shape[:2]
    down = (np.arange(height) / height)[:, None]
    half = cv2.resize((y * 255).astype(np.uint8), None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
    ground = cv2.resize(blur(cv2.medianBlur(half, 45), 1.5), (width, height)).astype(np.float32) / 255
    paper = np.percentile(ground.reshape(-1, 3), 75, axis=0)
    lift = np.clip(paper / np.maximum(ground, 0.2), 1, 2.2)
    y = np.clip(np.where((down >= lift_from)[:, :, None], y * lift, y), 0, 1)

    zone = blur(np.repeat((down > flatten_from).astype(np.float32), width, axis=1), 6)
    bare = smoothstep((blur(y.mean(2) / paper.mean(), 0.7) - 0.62) / 0.2) * zone
    grain = np.random.default_rng(1).normal(0, 0.006, (height, width, 1))
    return y * (1 - bare[:, :, None]) + np.clip(paper + grain, 0, 1) * bare[:, :, None]


def keep_print(picture, ink, solid):
    """White ink on glass: everything else becomes transparent."""
    brightness = picture.min(2)
    if ink:
        darkest, spread = ink
    else:
        darkest, spread = 38, 55
        ground = cv2.morphologyEx(cv2.GaussianBlur(brightness, (0, 0), 0.6), cv2.MORPH_OPEN, np.ones((23, 23)))
        if solid:
            height, width = ground.shape
            top, left, right = solid
            box = ground[int(top * height) :, int(left * width) : int(right * width)]
            np.minimum(box, 40, out=box)
        brightness = brightness - ground
    alpha = np.clip((brightness - darkest) / spread, 0, 1) * 255
    return with_mask(np.full(picture.shape, PRINT_COLOUR, np.uint8), blur(alpha.astype(np.uint8), 0.6))


def cut_out(picture, mask):
    mask = cv2.erode(mask, np.ones((3, 3)))
    return with_mask(np.clip((picture - 14) * 1.12, 0, 255), mask)


def with_mask(picture, mask):
    return np.dstack([picture, mask]).astype(np.uint8)


def finish(picture, mask, spec):
    if spec["paper"] == "print":
        return keep_print(picture, spec.get("ink"), spec.get("solid"))
    if spec["paper"] == "cutout":
        return cut_out(picture, mask)
    x = to_linear(picture / 255)
    if spec["paper"] == "dark":
        x = clear_haze(x)
    else:
        x = even_paper(x, spec.get("evenness", 0.95), white=spec["paper"] == "white")
    y = np.clip(to_srgb(x), 0, 1)
    if "shadow" in spec:
        y = remove_shadow(y, *spec["shadow"])
    y = y + 0.35 * (y - cv2.GaussianBlur(y, (0, 0), 1.1))  # sharpen a little
    return (np.clip(y, 0, 1) * 255).astype(np.uint8)


def save(picture, path):
    order = cv2.COLOR_BGRA2RGBA if picture.shape[2] == 4 else cv2.COLOR_BGR2RGB
    Image.fromarray(cv2.cvtColor(picture, order)).save(path, quality=85, method=6)


def write_sizes(sizes):
    lines = [f'  "{key}": {json.dumps(sizes[key])}' for key in sorted(sizes, key=int)]
    text = "{\n" + ",\n".join(lines) + "\n}\n"
    (DATA / "label_sizes.json").write_text(text, encoding="utf-8", newline="\n")


def main(names):
    specs = json.loads((DATA / "labels.json").read_text(encoding="utf-8"))
    bottles = json.loads((DATA / "bottles.json").read_text(encoding="utf-8"))
    sizes = json.loads((DATA / "label_sizes.json").read_text(encoding="utf-8"))
    for name in names or specs:
        spec, wine, side = specs[name], name[:-1], name[-1]
        source = f"photos/{spec.get('photo', name)}.jpg"
        photo = cv2.imread(str(DATA / source))
        if photo is None:
            sys.exit(f"{source} is missing")
        if spec.get("rotate"):
            photo = cv2.rotate(photo, cv2.ROTATE_90_COUNTERCLOCKWISE)
        picture, mask, size = flatten(photo, spec, HEIGHT[side])
        save(finish(correct_exposure(picture), mask, spec), DATA / "labels" / f"{name}.webp")
        if side != "n":  # a neck label is placed by hand in bottles.json
            radius = RADIUS[bottles[wine]["shape"]]
            measured = {
                "height": round(size["height"] * radius, 2),
                "centre": round(size["centre"] * radius, 2),
                "arc": round(size["arc"], 3),
            }
            sizes.setdefault(wine, {})["front" if side == "f" else "back"] = measured
        print(name)
    write_sizes(sizes)


if __name__ == "__main__":
    main(sys.argv[1:])

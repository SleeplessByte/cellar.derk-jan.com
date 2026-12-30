import { CELLAR_DATA } from "astro:env/server";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

// Also keeps other folders out of reach.
const NAME = /^(\d+[fbn]|new-\d+)$/;
const INBOX = "inbox";

function pathOf(name: string) {
  if (!CELLAR_DATA || !NAME.test(name)) {
    return undefined;
  }
  const folder = name.startsWith("new-") ? ["photos", INBOX] : ["photos"];
  return join(CELLAR_DATA, ...folder, `${name}.jpg`);
}

async function namesIn(...folder: string[]) {
  const files = await readdir(join(CELLAR_DATA!, ...folder));
  return files
    .filter((file) => file.endsWith(".jpg"))
    .map((file) => file.slice(0, -".jpg".length));
}

/** List the photos: first the ones without a wine, then by wine. */
export async function listPhotos() {
  if (!CELLAR_DATA) {
    return [];
  }
  await mkdir(join(CELLAR_DATA, "photos", INBOX), { recursive: true });
  const sorter = new Intl.Collator("en", { numeric: true });
  return [
    ...(await namesIn("photos", INBOX)).sort(sorter.compare),
    ...(await namesIn("photos")).sort(sorter.compare),
  ];
}

export async function readPhoto(name: string) {
  const path = pathOf(name);
  if (!path) {
    return undefined;
  }
  try {
    return await readFile(path);
  } catch {
    return undefined;
  }
}

/**
 * Save a photo.
 *
 * @param name the wine and the side, or "new-" and a number
 * @param body the JPEG
 * @param mayReplace whether it may take the place of an earlier photo
 * @returns what happened
 */
export async function savePhoto(
  name: string,
  body: Uint8Array,
  mayReplace: boolean,
) {
  const path = pathOf(name);
  if (!path) {
    return "invalid";
  }
  try {
    await writeFile(path, body, { flag: mayReplace ? "w" : "wx" });
    return "saved";
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      return "exists";
    }
    throw error;
  }
}

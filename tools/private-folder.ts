import { readFileSync } from "node:fs";
import { join } from "node:path";

const folder = process.env.CELLAR_DATA;
if (!folder) {
  throw new Error("Set CELLAR_DATA in .env, see .env.example");
}

/** Give the path of a file in the private folder. */
export const privatePath = (...names: string[]) => join(folder, ...names);

export const readPrivateJson = (name: string): unknown =>
  JSON.parse(readFileSync(privatePath(name), "utf8"));

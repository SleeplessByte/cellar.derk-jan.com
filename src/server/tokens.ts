import { createHash, randomBytes } from "node:crypto";

const CAPITALS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export const createToken = () => randomBytes(24).toString("base64url");

/**
 * Create a token for a share link.
 *
 * It has only capitals and digits, because a QR code stores them in fewer
 * squares. There are 32 of them, so that each one is equally likely.
 *
 * @returns 20 characters, with 100 random bits
 */
export const createShareToken = () =>
  Array.from(randomBytes(20), (byte) => CAPITALS[byte % 32]).join("");

export const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

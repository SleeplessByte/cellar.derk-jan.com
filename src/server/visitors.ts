import type { AstroCookies } from "astro";
import { sql } from "./database";
import { hashToken } from "./tokens";

export type Visitor =
  { role: "owner" } | { role: "guest"; id: number; name: string };

const COOKIE = "__Host-cellar";
const COOKIE_OPTIONS = {
  httpOnly: true,
  path: "/",
  sameSite: "lax",
  secure: true,
} as const;

/** The guest id that the database uses for a visitor: the owner has none. */
export const guestId = (visitor: Visitor) =>
  visitor.role === "guest" ? visitor.id : null;

export const hasSession = (cookies: AstroCookies) => cookies.has(COOKIE);

export function startSession(
  cookies: AstroCookies,
  token: string,
  expires: Date,
) {
  cookies.set(COOKIE, token, { ...COOKIE_OPTIONS, expires });
}

/**
 * Forget the visitor, also in the database when it is the owner.
 *
 * @param cookies the cookies of the request
 */
export async function endSession(cookies: AstroCookies) {
  const token = cookies.get(COOKIE)?.value;
  if (token) {
    await sql`DELETE FROM owner_tokens WHERE hash = ${hashToken(token)}`;
  }
  cookies.delete(COOKIE, COOKIE_OPTIONS);
}

/**
 * Find out who sent the request.
 *
 * @param cookies the cookies of the request
 * @returns the owner, a guest whose share link is still active, or nothing
 */
export async function findVisitor(
  cookies: AstroCookies,
): Promise<Visitor | undefined> {
  const token = cookies.get(COOKIE)?.value;
  if (!token) {
    return undefined;
  }
  const hash = hashToken(token);
  const [found] = await sql<{ id: number | null; name: string | null }>`
    SELECT NULL::integer AS id, NULL AS name FROM owner_tokens
    WHERE hash = ${hash} AND purpose = 'session' AND expires_at > now()
    UNION ALL
    SELECT guests.id, guests.name FROM guests
    JOIN shares ON shares.id = guests.share_id
    WHERE guests.token_hash = ${hash} AND shares.expires_at > now()`;
  if (!found) {
    return undefined;
  }
  if (found.id === null || found.name === null) {
    return { role: "owner" };
  }
  return { role: "guest", id: found.id, name: found.name };
}

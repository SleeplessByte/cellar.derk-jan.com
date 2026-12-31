import { sql, transaction } from "./database";
import { createShareToken, createToken, hashToken } from "./tokens";

const SHARE_HOURS = 24;
const GUESTS_PER_SHARE = 250;
export const NAME_LENGTH = 40;

interface Share {
  token: string;
  expiresAt: number;
}

export async function activeShare(): Promise<Share | undefined> {
  const [share] = await sql<Share>`
    SELECT token,
      (extract(epoch FROM expires_at) * 1000)::float8 AS "expiresAt"
    FROM shares WHERE expires_at > now() ORDER BY id DESC LIMIT 1`;
  return share;
}

export async function endShare() {
  await sql`UPDATE shares SET expires_at = now() WHERE expires_at > now()`;
}

export async function startShare() {
  await endShare();
  await sql`
    INSERT INTO shares (token, expires_at)
    VALUES (${createShareToken()}, now() + make_interval(hours => ${SHARE_HOURS}))`;
}

export async function isShareActive(token: string) {
  const [share] = await sql`
    SELECT id FROM shares WHERE token = ${token} AND expires_at > now()`;
  return share !== undefined;
}

/**
 * Let a guest in through a share link.
 *
 * @param token the token from the link
 * @param name how the others see the guest
 * @returns the session, or nothing when the link ended or is full
 */
export function joinShare(token: string, name: string) {
  return transaction(async (client) => {
    const { rows } = await client.query<{ id: number; expires_at: Date }>(
      `SELECT id, expires_at FROM shares
       WHERE token = $1 AND expires_at > now() FOR UPDATE`,
      [token],
    );
    if (!rows.length) {
      return undefined;
    }
    const [share] = rows;
    const session = createToken();
    const { rowCount } = await client.query(
      `INSERT INTO guests (share_id, name, token_hash)
       SELECT $1, $2, $3
       WHERE (SELECT count(*) FROM guests WHERE share_id = $1) < $4`,
      [share.id, name, hashToken(session), GUESTS_PER_SHARE],
    );
    if (!rowCount) {
      return undefined;
    }
    return { token: session, expires: share.expires_at };
  });
}

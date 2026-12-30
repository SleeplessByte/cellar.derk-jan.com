import type { CellarState } from "../components/Cellar/types";
import { sql } from "./database";
import { guestId, type Visitor } from "./visitors";

const OWNER_NAME = "Derk-Jan";

/**
 * Read everything that visitors can change.
 *
 * @param visitor who asks, to mark what is theirs
 * @returns the bottles and the ratings of every wine
 */
export async function readState(visitor: Visitor): Promise<CellarState> {
  const [counts, emptied, ratings] = await Promise.all([
    sql<{ wine: number; count: number }>`
      SELECT wine_id AS wine, sum(change)::int AS count
      FROM bottle_changes GROUP BY wine_id`,
    sql<{
      wine: number;
      guest: number | null;
      name: string | null;
      at: number;
    }>`
      SELECT wine_id AS wine, guest_id AS guest, name,
        (extract(epoch FROM changed_at) * 1000)::float8 AS at
      FROM bottle_changes LEFT JOIN guests ON guests.id = guest_id
      WHERE change = -1 ORDER BY bottle_changes.id DESC`,
    sql<{
      id: number;
      wine: number;
      guest: number | null;
      name: string | null;
      stars: number | null;
      comment: string;
      at: number;
    }>`
      SELECT ratings.id, wine_id AS wine, guest_id AS guest, name, stars, comment,
        (extract(epoch FROM rated_at) * 1000)::float8 AS at
      FROM ratings LEFT JOIN guests ON guests.id = guest_id
      ORDER BY rated_at DESC`,
  ]);
  const me = guestId(visitor);
  return {
    bottles: Object.fromEntries(
      counts.map(({ wine, count }) => [
        wine,
        {
          count,
          emptied: emptied
            .filter((change) => change.wine === wine)
            .map(({ guest, name, at }) => ({
              by: name ?? OWNER_NAME,
              isMine: guest === me,
              at,
            })),
        },
      ]),
    ),
    ratings: ratings.map(({ guest, name, ...rating }) => ({
      ...rating,
      by: name ?? OWNER_NAME,
      isMine: guest === me,
    })),
  };
}

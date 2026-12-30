import { sql, transaction } from "./database";
import { guestId, type Visitor } from "./visitors";

const MOST_BOTTLES = 999;

/**
 * Add a bottle to a wine, or take one off.
 *
 * Locks the wine first, so that people who take the last bottle at the same
 * moment wait for each other, and only one of them gets it.
 *
 * @param visitor who does it
 * @param wine the id of the wine
 * @param change 1 or -1
 * @returns whether it happened
 */
export function changeBottles(visitor: Visitor, wine: number, change: 1 | -1) {
  return transaction(async (client) => {
    await client.query("SELECT id FROM wines WHERE id = $1 FOR UPDATE", [wine]);
    const { rowCount } = await client.query(
      `INSERT INTO bottle_changes (wine_id, guest_id, change)
       SELECT id, $2::integer, $3::smallint FROM wines
       WHERE id = $1 AND (
         SELECT coalesce(sum(change), 0) FROM bottle_changes WHERE wine_id = $1
       ) + $3::smallint BETWEEN 0 AND $4::integer`,
      [wine, guestId(visitor), change, MOST_BOTTLES],
    );
    return rowCount === 1;
  });
}

/**
 * Take away a bottle that was counted by mistake.
 *
 * The bottle was never there, so this removes an addition: a change of -1 would
 * say that somebody emptied it.
 *
 * @param wine the id of the wine
 * @returns whether there was a bottle
 */
export function removeBottle(wine: number) {
  return transaction(async (client) => {
    await client.query("SELECT id FROM wines WHERE id = $1 FOR UPDATE", [wine]);
    const { rowCount } = await client.query(
      `DELETE FROM bottle_changes
       WHERE id = (
         SELECT max(id) FROM bottle_changes WHERE wine_id = $1 AND change = 1
       ) AND (
         SELECT sum(change) FROM bottle_changes WHERE wine_id = $1
       ) > 0`,
      [wine],
    );
    return rowCount === 1;
  });
}

/**
 * Put back the last bottle that this visitor took off a wine.
 *
 * @param visitor who does it
 * @param wine the id of the wine
 * @returns whether there was one
 */
export async function undoEmpty(visitor: Visitor, wine: number) {
  const undone = await sql`
    DELETE FROM bottle_changes WHERE id = (
      SELECT id FROM bottle_changes
      WHERE wine_id = ${wine} AND change = -1
        AND guest_id IS NOT DISTINCT FROM ${guestId(visitor)}::integer
      ORDER BY id DESC LIMIT 1
    ) RETURNING id`;
  return undone.length === 1;
}

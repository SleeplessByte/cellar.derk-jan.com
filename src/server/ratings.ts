import { sql } from "./database";
import { guestId, type Visitor } from "./visitors";

export const COMMENT_LENGTH = 1000;

export async function saveRating(
  visitor: Visitor,
  wine: number,
  stars: number | null,
  comment: string,
) {
  await sql`
    INSERT INTO ratings (wine_id, guest_id, stars, comment)
    VALUES (${wine}, ${guestId(visitor)}, ${stars}, ${comment})
    ON CONFLICT (wine_id, guest_id) DO UPDATE
    SET stars = excluded.stars, comment = excluded.comment, rated_at = now()`;
}

/**
 * Remove a rating: guests only their own, the owner any.
 *
 * @param visitor who does it
 * @param rating the id of the rating
 * @returns whether it was removed
 */
export async function removeRating(visitor: Visitor, rating: number) {
  const isOwner = visitor.role === "owner" ? 1 : 0;
  const removed = await sql`
    DELETE FROM ratings WHERE id = ${rating}
      AND (${isOwner}::integer = 1 OR guest_id = ${guestId(visitor)}::integer)
    RETURNING id`;
  return removed.length === 1;
}

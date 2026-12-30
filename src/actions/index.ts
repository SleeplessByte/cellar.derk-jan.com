import {
  ActionError,
  defineAction,
  type ActionAPIContext,
} from "astro:actions";
import { z } from "astro/zod";
import { changeBottles, removeBottle, undoEmpty } from "../server/bottles";
import { COMMENT_LENGTH, removeRating, saveRating } from "../server/ratings";
import { shareDetails } from "../server/share-details";
import { endShare, startShare } from "../server/shares";
import { readState } from "../server/state";
import type { Visitor } from "../server/visitors";

const id = z.number().int().positive();
const ofWine = z.object({ wine: id });

function visitorOf({ locals }: ActionAPIContext): Visitor {
  if (!locals.visitor) {
    throw new ActionError({ code: "UNAUTHORIZED" });
  }
  return locals.visitor;
}

function requireOwner(context: ActionAPIContext) {
  const visitor = visitorOf(context);
  if (visitor.role !== "owner") {
    throw new ActionError({ code: "FORBIDDEN" });
  }
  return visitor;
}

/**
 * Turn a refused change into an error.
 *
 * @param happened whether the change went through
 */
function requireChange(happened: boolean) {
  if (!happened) {
    throw new ActionError({ code: "CONFLICT" });
  }
}

export const server = {
  readState: defineAction({
    handler: (_input, context) => readState(visitorOf(context)),
  }),
  emptyBottle: defineAction({
    input: ofWine,
    handler: async ({ wine }, context) => {
      const visitor = visitorOf(context);
      requireChange(await changeBottles(visitor, wine, -1));
      return readState(visitor);
    },
  }),
  undoEmpty: defineAction({
    input: ofWine,
    handler: async ({ wine }, context) => {
      const visitor = visitorOf(context);
      requireChange(await undoEmpty(visitor, wine));
      return readState(visitor);
    },
  }),
  addBottle: defineAction({
    input: ofWine,
    handler: async ({ wine }, context) => {
      const owner = requireOwner(context);
      requireChange(await changeBottles(owner, wine, 1));
      return readState(owner);
    },
  }),
  removeBottle: defineAction({
    input: ofWine,
    handler: async ({ wine }, context) => {
      const owner = requireOwner(context);
      requireChange(await removeBottle(wine));
      return readState(owner);
    },
  }),
  saveRating: defineAction({
    input: z
      .object({
        wine: id,
        stars: z.number().int().min(1).max(5).nullable(),
        comment: z.string().trim().max(COMMENT_LENGTH),
      })
      .refine(({ stars, comment }) => stars !== null || comment !== ""),
    handler: async ({ wine, stars, comment }, context) => {
      const visitor = visitorOf(context);
      await saveRating(visitor, wine, stars, comment);
      return readState(visitor);
    },
  }),
  removeRating: defineAction({
    input: z.object({ rating: id }),
    handler: async ({ rating }, context) => {
      const visitor = visitorOf(context);
      requireChange(await removeRating(visitor, rating));
      return readState(visitor);
    },
  }),
  readShare: defineAction({
    handler: (_input, context) => {
      requireOwner(context);
      return shareDetails(context);
    },
  }),
  startShare: defineAction({
    handler: async (_input, context) => {
      requireOwner(context);
      await startShare();
      return shareDetails(context);
    },
  }),
  endShare: defineAction({
    handler: async (_input, context) => {
      requireOwner(context);
      await endShare();
    },
  }),
};

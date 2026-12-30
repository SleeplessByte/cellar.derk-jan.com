import type { APIRoute } from "astro";
import { endSession } from "../../server/visitors";

export const POST: APIRoute = async ({ cookies, locals, redirect }) => {
  await endSession(cookies);
  return redirect(`/${locals.lang}/login`, 303);
};

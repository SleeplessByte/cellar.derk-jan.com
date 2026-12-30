import type { APIRoute } from "astro";
import { readFile } from "../../server/wines";

const YEAR = 31_536_000;

/**
 * Serve a label image without a login check.
 *
 * Its name is a hash of the image, which nobody can guess, so the CDN can keep
 * it: otherwise every visitor would cost a database query per label.
 *
 * @param context the context of the request
 * @returns the image
 */
export const GET: APIRoute = async ({ params }) => {
  const image = await readFile(`${params.name}.webp`);
  if (!image) {
    return new Response(null, { status: 404 });
  }
  return new Response(new Uint8Array(image), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": `public, max-age=${YEAR}, immutable`,
      "Netlify-CDN-Cache-Control": `public, durable, max-age=${YEAR}, immutable`,
    },
  });
};

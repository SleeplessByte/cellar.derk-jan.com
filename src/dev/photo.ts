import type { APIRoute } from "astro";
import { readPhoto, savePhoto } from "./photo-files";

const STATUS = { saved: 201, exists: 409, invalid: 400 };

export const GET: APIRoute = async ({ params }) => {
  const photo = await readPhoto(params.name!);
  if (!photo) {
    return new Response(null, { status: 404 });
  }
  return new Response(new Uint8Array(photo), {
    headers: { "Content-Type": "image/jpeg" },
  });
};

export const PUT: APIRoute = async ({ params, request, url }) => {
  const result = await savePhoto(
    params.name!,
    new Uint8Array(await request.arrayBuffer()),
    url.searchParams.has("replace"),
  );
  return new Response(null, { status: STATUS[result] });
};

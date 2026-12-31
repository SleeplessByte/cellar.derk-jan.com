import { ActionError } from "astro:actions";
import { defineMiddleware } from "astro:middleware";
import { chooseLang, isLang } from "./i18n";
import { findVisitor, hasSession } from "./server/visitors";

/** What people may open without a session, after the language. */
const PUBLIC_PAGES = ["login", "share"];
/** The first part of the addresses that have no language. */
const WITHOUT_LANG = ["_actions", "dev", "labels"];

const POLICY = [
  "default-src 'self'",
  "img-src 'self' data:",
  // The map places its bottles with style attributes.
  "style-src 'self' 'unsafe-inline'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
].join("; ");

export const onRequest = defineMiddleware(async (context, next) => {
  const { cookies, locals, request, url } = context;
  const isRead = request.method === "GET" || request.method === "HEAD";
  // Cookies with SameSite also come along from other derk-jan.com subdomains.
  if (!isRead && request.headers.get("Origin") !== url.origin) {
    return new Response("Wrong origin", { status: 403 });
  }

  const [, first, page] = url.pathname.split("/");
  if (isRead && !isLang(first) && !WITHOUT_LANG.includes(first)) {
    const lang = chooseLang(request.headers.get("Accept-Language"));
    const path =
      url.pathname === "/" ? "" : url.pathname.replace(/^\/S\//, "/share/");
    return context.redirect(`/${lang}${path}${url.search}`);
  }
  locals.lang = isLang(first) ? first : "en";

  const isLabel = first === "labels";
  if (!isLabel) {
    locals.visitor = await findVisitor(cookies);
  }

  let response: Response;
  if (locals.visitor || isLabel || PUBLIC_PAGES.includes(page)) {
    response = await next();
  } else if (first === "_actions") {
    response = Response.json(new ActionError({ code: "UNAUTHORIZED" }), {
      status: 401,
    });
  } else {
    const query = hasSession(cookies) ? "?ended" : "";
    response = context.redirect(`/${locals.lang}/login${query}`);
  }

  const { headers } = response;
  if (!headers.has("Cache-Control")) {
    headers.set("Cache-Control", "private, no-store");
  }
  headers.set("X-Robots-Tag", "noindex, nofollow");
  headers.set("X-Content-Type-Options", "nosniff");
  // With "no-referrer", browsers send forms without a usable Origin header.
  headers.set("Referrer-Policy", "same-origin");
  if (import.meta.env.PROD) {
    headers.set("Content-Security-Policy", POLICY);
    headers.set("Strict-Transport-Security", "max-age=31536000");
  }
  return response;
});

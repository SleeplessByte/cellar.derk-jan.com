import { renderSVG } from "uqr";
import { publicOrigin } from "./origin";
import { activeShare } from "./shares";

/**
 * Describe the active share link for the owner.
 *
 * @param context the context of the action
 * @returns the link, its QR code and its end, or null without an active link
 */
export async function shareDetails(
  context: Parameters<typeof publicOrigin>[0],
) {
  const share = await activeShare();
  if (!share) {
    return null;
  }
  const link = `${publicOrigin(context)}/share/${share.token}`;
  const svg = renderSVG(link, {
    border: 2,
    whiteColor: "#fdf1ea",
    blackColor: "#17050a",
  });
  return {
    link,
    expiresAt: share.expiresAt,
    code: `data:image/svg+xml,${encodeURIComponent(svg)}`,
  };
}

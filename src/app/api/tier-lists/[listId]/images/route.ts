import { NextResponse } from "next/server";
import { TIER_LIST_LIMITS } from "@/lib/tier-lists";
import { requireRouteSession } from "@/server/auth/route-session";
import { AppError, forbidden, invalid } from "@/server/errors";
import { errorResponse, isTrustedOrigin, readBodyLimited } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { addImageItem } from "@/server/services/tier-lists";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;
const TOO_LARGE = `Pictures must be under ${TIER_LIST_LIMITS.imageBytes / 1024 / 1024} MB.`;

/**
 * Adds a picture to a tier list: a new item (in `tierId`, or unranked), or a new picture for the item
 * `itemId`. People who can edit the list; pictures are re-encoded as WebP on the server.
 */
export async function POST(req: Request, context: { params: Promise<{ listId: string }> }) {
  try {
    if (!isTrustedOrigin(req)) throw forbidden("Cross-site request blocked.");
    const { actor } = await requireRouteSession(req);
    // Generous: a unit list is often a hundred pictures dropped in at once.
    enforceRateLimit(`tier-image:${actor.userId}`, 1000, 60 * 60 * 1000);
    const { listId } = await context.params;
    if (!UUID.test(listId)) throw invalid("Unknown tier list.");
    const body = await readBodyLimited(req, TIER_LIST_LIMITS.imageBytes + 64 * 1024, TOO_LARGE);
    const form = await new Response(new Uint8Array(body), { headers: { "content-type": req.headers.get("content-type") ?? "" } }).formData().catch(() => {
      throw invalid("Choose a picture to upload.");
    });
    const file = form.get("file");
    if (!(file instanceof File)) throw invalid("Choose a picture to upload.");
    if (file.size > TIER_LIST_LIMITS.imageBytes) throw new AppError("PAYLOAD_TOO_LARGE", TOO_LARGE);
    const field = (name: string) => {
      const value = form.get(name);
      return typeof value === "string" && value ? value : null;
    };
    const tierId = field("tierId");
    const itemId = field("itemId");
    if ((tierId && !UUID.test(tierId)) || (itemId && !UUID.test(itemId))) throw invalid("Unknown tier.");
    const item = await addImageItem(actor, {
      listId,
      buffer: Buffer.from(await file.arrayBuffer()),
      name: field("name")?.slice(0, TIER_LIST_LIMITS.itemName) ?? "",
      tierId,
      itemId,
    });
    return NextResponse.json({ data: item });
  } catch (error) {
    return errorResponse(error);
  }
}

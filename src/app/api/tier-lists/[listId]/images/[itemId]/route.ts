import { requireRouteSession } from "@/server/auth/route-session";
import { invalid } from "@/server/errors";
import { errorResponse } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { readItemImage } from "@/server/services/tier-lists";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

/** An item's picture as same-origin bytes, so exporting the list as an image can draw it on a canvas. */
export async function GET(req: Request, context: { params: Promise<{ listId: string; itemId: string }> }) {
  try {
    const { actor } = await requireRouteSession(req);
    enforceRateLimit(`tier-image-read:${actor.userId}`, 6000, 60 * 60 * 1000);
    const { listId, itemId } = await context.params;
    if (!UUID.test(listId) || !UUID.test(itemId)) throw invalid("Unknown picture.");
    const bytes = await readItemImage(actor, { listId, itemId });
    return new Response(new Uint8Array(bytes), {
      headers: { "content-type": "image/webp", "cache-control": "private, max-age=600", "x-content-type-options": "nosniff" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

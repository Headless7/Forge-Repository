import { SITE } from "@/lib/site";
import { appOrigin } from "@/server/env";

export const dynamic = "force-dynamic";

/** RFC 9116: where to report a security problem. Expires a year ahead on every request. */
export function GET() {
  const expires = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
  const body = [
    `Contact: mailto:${SITE.contactEmail}`,
    `Expires: ${expires}`,
    "Preferred-Languages: en",
    `Canonical: ${appOrigin()}/.well-known/security.txt`,
    "",
  ].join("\n");
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=86400" } });
}

import type { MetadataRoute } from "next";
import { appOrigin } from "@/server/env";

// Read APP_URL when served, not at build time (the build may not see the production URL).
export const dynamic = "force-dynamic";

/** Only the public pages are for crawlers; everything else is the signed-in app. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: ["/$", "/privacy", "/terms", "/contact"], disallow: "/" },
    sitemap: `${appOrigin()}/sitemap.xml`,
  };
}

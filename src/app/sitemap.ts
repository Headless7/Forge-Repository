import type { MetadataRoute } from "next";
import { appOrigin } from "@/server/env";

// Read APP_URL when served, not at build time (the build may not see the production URL).
export const dynamic = "force-dynamic";

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = appOrigin();
  return ["", "/privacy", "/terms", "/contact"].map((path) => ({ url: `${origin}${path || "/"}` }));
}

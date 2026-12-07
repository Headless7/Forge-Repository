import type { ReactNode } from "react";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-chrome";

/** Pages anyone can read without signing in: privacy, terms, contact. */
export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate min-h-full overflow-x-clip">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] bg-[radial-gradient(ellipse_at_50%_0%,var(--accent-soft),transparent_70%)]" />
      <SiteHeader />
      <main id="main" className="mx-auto w-full max-w-3xl px-5 pb-10 pt-8 sm:px-8 sm:pt-12">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

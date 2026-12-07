import type { ReactNode } from "react";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-chrome";

/** Pages anyone can read without signing in: privacy, terms, contact. Always dark, like the landing page. */
export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div data-theme="dark" className="site relative isolate flex min-h-full flex-col overflow-x-clip bg-bg text-fg">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[30rem] bg-[radial-gradient(55%_50%_at_50%_0%,rgba(255,255,255,0.07),transparent_70%)]" />
      <SiteHeader />
      <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-12 sm:px-8 sm:pt-20">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

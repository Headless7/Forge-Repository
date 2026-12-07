import Link from "next/link";
import type { ReactNode } from "react";
import { ForgeMark } from "@/components/marketing/site-chrome";

const LINKS = [
  ["/privacy", "Privacy"],
  ["/terms", "Terms"],
  ["/contact", "Contact"],
] as const;

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="relative flex min-h-full items-start justify-center overflow-hidden px-4 py-[8vh] sm:items-center sm:py-12">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "linear-gradient(var(--border) 1px, transparent 1px), linear-gradient(90deg, var(--border) 1px, transparent 1px)",
          backgroundSize: "44px 44px",
          maskImage: "radial-gradient(ellipse at 50% 30%, black 20%, transparent 70%)",
        }}
      />
      <div className="relative w-full max-w-[400px]">
        <Link href="/" className="mx-auto mb-6 flex w-fit items-center justify-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent">
          <ForgeMark className="size-8" />
          <span className="text-lg font-semibold tracking-tight">Forge</span>
        </Link>
        {children}
        <nav aria-label="Legal" className="mt-6 flex items-center justify-center gap-1 text-[12px] text-fg-subtle">
          {LINKS.map(([href, label]) => (
            <Link key={href} href={href} className="inline-flex min-h-6 items-center rounded px-2 hover:text-fg-muted">
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </main>
  );
}

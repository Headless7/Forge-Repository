import Link from "next/link";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

export function ForgeMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path d="M16 3 L28 16 L16 29 L4 16 Z" fill="var(--accent)" />
      <path d="M16 9.5 L22 16 L16 22.5 L10 16 Z" fill="#ece9ff" />
    </svg>
  );
}

const linkClass =
  "inline-flex min-h-8 items-center rounded-md px-2.5 text-[13px] font-medium text-fg-muted transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export function SiteHeader() {
  return (
    <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-5 py-5 sm:px-8">
      <Link href="/" className="flex items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent">
        <ForgeMark />
        <span className="text-[17px] font-semibold tracking-tight">{SITE.name}</span>
      </Link>
      <nav aria-label="Main" className="flex items-center gap-1">
        {/* On phones About and Contact live in the footer, so Sign in always fits. */}
        <Link href="/#about" className={cn(linkClass, "hidden sm:inline-flex")}>
          About
        </Link>
        <Link href="/contact" className={cn(linkClass, "hidden sm:inline-flex")}>
          Contact
        </Link>
        <Link
          href="/sign-in"
          className="ml-1 inline-flex h-9 items-center whitespace-nowrap rounded-full bg-accent px-4 text-[13px] font-semibold text-accent-fg shadow-sm transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          Sign in
        </Link>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="relative z-10 mx-auto w-full max-w-6xl px-5 pb-8 pt-10 sm:px-8">
      <div className="flex flex-col gap-4 border-t border-border pt-6 text-[13px] text-fg-subtle sm:flex-row sm:items-center sm:justify-between">
        <p>
          © {new Date().getFullYear()} {SITE.name}. A private workspace for game studios.
        </p>
        <nav aria-label="Footer" className="-mx-2.5 flex flex-wrap items-center gap-x-1 gap-y-1">
          <Link href="/privacy" className={linkClass}>
            Privacy
          </Link>
          <Link href="/terms" className={linkClass}>
            Terms
          </Link>
          <Link href="/contact" className={linkClass}>
            Contact
          </Link>
          <a href={`mailto:${SITE.contactEmail}`} className={linkClass}>
            {SITE.contactEmail}
          </a>
        </nav>
      </div>
    </footer>
  );
}

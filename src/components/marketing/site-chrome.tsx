import Link from "next/link";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";
import { siteContainer } from "./layout";

export function ForgeMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path d="M16 3 L28 16 L16 29 L4 16 Z" fill="var(--accent)" />
      <path d="M16 9.5 L22 16 L16 22.5 L10 16 Z" fill="#ece9ff" />
    </svg>
  );
}

const navLink =
  "inline-flex min-h-8 items-center rounded-md px-2 text-[14px] text-fg-muted transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:px-3";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-bg/80 backdrop-blur-md">
      <div className={cn(siteContainer, "flex h-16 items-center gap-2")}>
        <Link href="/" className="flex min-h-8 items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
          <ForgeMark className="size-6" />
          <span className="text-[17px] font-semibold tracking-[-0.02em]">{SITE.name}</span>
        </Link>
        <nav aria-label="Main" className="ml-auto flex items-center">
          <Link href="/#about" className={navLink}>
            About
          </Link>
          <Link href="/contact" className={navLink}>
            Contact
          </Link>
          <span aria-hidden className="mx-2 hidden h-4 w-px bg-white/10 sm:block" />
          <Link
            href="/sign-in"
            className="ml-2 inline-flex h-9 items-center whitespace-nowrap rounded-full bg-white px-4 text-[14px] font-medium text-black transition-colors hover:bg-white/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:ml-0"
          >
            Sign in
          </Link>
        </nav>
      </div>
    </header>
  );
}

const footerLink = "inline-flex min-h-7 items-center rounded-sm text-[14px] text-fg-muted transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

const FOOTER_COLUMNS: Array<{ title: string; links: Array<[href: string, label: string]> }> = [
  {
    title: "Product",
    links: [
      ["/#boards", "Boards"],
      ["/#review", "Review"],
      ["/#roblox", "Roblox previews"],
      ["/#discord", "Discord"],
      ["/#private", "Privacy and access"],
    ],
  },
  {
    title: "Access",
    links: [
      ["/sign-in", "Sign in"],
      ["/sign-up", "Create your account"],
      ["/contact", "Contact"],
    ],
  },
  {
    title: "Legal",
    links: [
      ["/privacy", "Privacy"],
      ["/terms", "Terms"],
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-white/[0.06]">
      <div className={cn(siteContainer, "grid gap-10 py-14 sm:grid-cols-3 lg:grid-cols-[minmax(0,1fr)_repeat(3,11rem)]")}>
        <div className="sm:col-span-3 lg:col-span-1">
          <Link href="/" className="inline-flex min-h-8 items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
            <ForgeMark className="size-5" />
            <span className="text-[15px] font-semibold tracking-[-0.02em]">{SITE.name}</span>
          </Link>
          <p className="mt-3 max-w-[30ch] text-[14px] leading-relaxed text-fg-subtle">A private workspace for Roblox game studios.</p>
        </div>
        {FOOTER_COLUMNS.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <p className="text-[13px] font-medium text-fg">{column.title}</p>
            <ul className="mt-3 grid gap-1.5">
              {column.links.map(([href, label]) => (
                <li key={href}>
                  <Link href={href} className={footerLink}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-white/[0.06]">
        <div className={cn(siteContainer, "flex flex-col gap-2 py-6 text-[13px] text-fg-subtle sm:flex-row sm:items-center sm:justify-between")}>
          <p>
            © {new Date().getFullYear()} {SITE.name}
          </p>
          <a href={`mailto:${SITE.contactEmail}`} className={cn(footerLink, "w-fit text-[13px]")}>
            {SITE.contactEmail}
          </a>
        </div>
      </div>
    </footer>
  );
}

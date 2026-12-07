import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** The page column every part of the public site lines up on. */
export const siteContainer = "mx-auto w-full max-w-[75rem] px-5 sm:px-8";

/** Inline text link on the public site. */
export const siteLink =
  "rounded-sm text-fg underline decoration-white/30 underline-offset-[3px] transition-colors hover:decoration-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

/** White, fully rounded primary action. */
export const pillPrimary =
  "inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-white px-5 text-[14px] font-medium text-black transition-colors hover:bg-white/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

/** Outlined secondary action that sits next to a primary pill. */
export const pillSecondary =
  "inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-white/[0.03] px-5 text-[14px] font-medium text-fg transition-colors hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

/** The small label above a section heading: a coloured icon and the section's name. */
export function Eyebrow({ icon: Icon, color, children }: { icon: LucideIcon; color: string; children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-[14px] font-medium text-fg-muted">
      <Icon className="size-4" style={{ color }} aria-hidden />
      {children}
    </p>
  );
}

/** Section heading: large, tight and white. */
export function SectionTitle({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  return (
    <h2 id={id} className={cn("text-[2rem] font-medium leading-[1.05] tracking-[-0.035em] text-balance sm:text-[2.75rem]", className)}>
      {children}
    </h2>
  );
}

import { Mail } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection } from "@/components/marketing/legal";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description: "How to reach the Forge team for support, an activation key, or to report a security problem.",
  robots: { index: true, follow: true },
};

export default function ContactPage() {
  return (
    <LegalPage title="Contact">
      <p>For support, a studio of your own, privacy requests or security reports, email us.</p>

      <a
        href={`mailto:${SITE.contactEmail}`}
        className="flex items-center gap-3 rounded-xl border border-border-strong/60 bg-surface/80 p-4 no-underline! shadow-sm transition-colors hover:bg-surface-3 hover:no-underline!"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent">
          <Mail className="size-5" aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="block text-[12px] text-fg-subtle">Email us</span>
          <span className="block truncate text-[15px] font-semibold text-fg">{SITE.contactEmail}</span>
        </span>
      </a>

      <LegalSection title="What to write to us about">
        <ul>
          <li>
            <strong>Support:</strong> trouble signing in, an invitation that doesn&apos;t work, or a bug. Include the email address on your account.
          </li>
          <li>
            <strong>A studio of your own:</strong> creating a studio needs an activation key from us. Tell us a little about your team and what you make.
          </li>
          <li>
            <strong>Privacy requests:</strong> access, correction or removal of your data. See the <Link href="/privacy">privacy policy</Link>.
          </li>
          <li>
            <strong>Security problems:</strong> if you found a vulnerability, please tell us privately before sharing it anywhere else.
          </li>
        </ul>
      </LegalSection>

      <p>
        Already have an invitation? <Link href="/">Open it from the home page</Link>. Already a member? <Link href="/sign-in">Sign in</Link>.
      </p>
    </LegalPage>
  );
}

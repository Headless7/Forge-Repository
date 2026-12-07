import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/marketing/legal";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What Forge collects, why, who it is shared with and how to have it removed.",
  robots: { index: true, follow: true },
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" updated={SITE.legalUpdated}>
      <p>
        Forge is a private workspace where game studios plan and review their work. This page explains what we collect when you use it, why, and what you can ask us to do. Questions go to{" "}
        <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>.
      </p>

      <LegalSection title="Who runs Forge">
        <p>Forge is run by its site operator (&ldquo;we&rdquo;). Each studio decides what work and files it puts into Forge; we run the service it uses.</p>
      </LegalSection>

      <LegalSection title="What we collect">
        <ul>
          <li>
            <strong>Account details:</strong> your display name, username, email address and a hash of your password (never the password itself). If you sign in with Discord or Google, we receive your account ID, name, email address and avatar from them.
          </li>
          <li>
            <strong>What you add to a studio:</strong> boards, cards, comments, checklists, forum items and the files you upload, plus the review activity around them. The studio&apos;s owners and admins can see and manage this.
          </li>
          <li>
            <strong>Sign-in sessions:</strong> a cookie keeps you signed in. For each session we store the IP address and browser it was opened from, so you can review and end your sessions from your account page and so we can spot abuse.
          </li>
          <li>
            <strong>Notifications:</strong> if you turn them on, your browser&apos;s push subscription and, if you link it, your Discord account, so we can deliver the notifications you chose.
          </li>
        </ul>
        <p>We don&apos;t use advertising or analytics trackers, and we don&apos;t sell personal data.</p>
      </LegalSection>

      <LegalSection title="Why we use it">
        <p>Only to run the service: signing you in, showing your studio&apos;s work to the people it is shared with, sending invitations, confirmations, password resets and the notifications you asked for, and keeping Forge secure.</p>
      </LegalSection>

      <LegalSection title="Who it is shared with">
        <p>Only the providers that run Forge for us, each with only what it needs:</p>
        <ul>
          <li>Railway hosts the application and its database.</li>
          <li>Cloudflare provides DNS and private file storage (R2). Files are reachable only through short-lived, signed links.</li>
          <li>Resend delivers our emails, such as invitations and password resets.</li>
          <li>Your browser&apos;s push service (from Google, Mozilla, Apple or Microsoft) carries push notifications, if you turn them on.</li>
          <li>Discord and Google, only if you sign in with them or a studio links a Discord server to a project.</li>
        </ul>
        <p>We may also disclose information when the law requires it.</p>
      </LegalSection>

      <LegalSection title="Cookies and browser storage">
        <p>We set one essential cookie, which keeps you signed in. The app also remembers a few interface choices in your browser, such as collapsed folders. Nothing is used for advertising or tracking.</p>
      </LegalSection>

      <LegalSection title="How long we keep it">
        <p>Account and studio data is kept for as long as the account or studio exists. Sign-in sessions expire, and you can end them early from your account page.</p>
      </LegalSection>

      <LegalSection title="Your choices">
        <p>
          You can edit your profile, end sessions and unlink Discord or Google on your account page. To get a copy of your personal data, correct it, or have your account deleted, email <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a> from the address on your account. Work you added to a studio belongs to that studio, so ask its admins about removing it.
        </p>
      </LegalSection>

      <LegalSection title="Security">
        <p>Connections use HTTPS, passwords are hashed, files are stored privately, and access is checked on the server for every request. If you find a security problem, please tell us at the address above.</p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>When this policy changes, the date at the top of this page changes with it.</p>
      </LegalSection>
    </LegalPage>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection } from "@/components/marketing/legal";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms of use",
  description: "The rules for using Forge, a private workspace for game studios.",
  robots: { index: true, follow: true },
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use" updated={SITE.legalUpdated}>
      <p>By creating an account or using Forge you agree to these terms. If you don&apos;t agree, please don&apos;t use it.</p>

      <LegalSection title="Access is by invitation">
        <p>Forge is private. A new studio needs an activation key from the site operator, and everyone else joins a studio through an invitation from its admins. Invitation links and activation keys are meant for you only, so don&apos;t share them.</p>
      </LegalSection>

      <LegalSection title="Your account">
        <ul>
          <li>Give accurate details and keep your password secret. You are responsible for what happens under your account.</li>
          <li>Tell us promptly if you think someone else has access to it.</li>
          <li>We may suspend or remove accounts that break these terms or put the service or other people at risk.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Your content">
        <p>You and your studio own the work you upload. You give us permission to store, process and display it as needed to run Forge for the people you share it with, for example to make previews. You confirm you have the right to upload it.</p>
      </LegalSection>

      <LegalSection title="Acceptable use">
        <ul>
          <li>Don&apos;t upload anything unlawful, or malware, or content you have no right to share.</li>
          <li>Don&apos;t try to access other studios&apos; data, probe or disrupt the service, or work around its limits.</li>
          <li>Don&apos;t use Forge to harass people or send spam.</li>
        </ul>
      </LegalSection>

      <LegalSection title="The service">
        <p>We work to keep Forge available and your data safe, but it is provided &ldquo;as is&rdquo;, without guarantees of uninterrupted or error-free operation. Keep your own copies of work that matters. To the extent the law allows, we are not liable for indirect or consequential losses, or for loss of data or profits.</p>
      </LegalSection>

      <LegalSection title="Ending your use">
        <p>
          You can stop using Forge at any time and ask us to delete your account by emailing us. How we handle your data is described in the <Link href="/privacy">privacy policy</Link>.
        </p>
      </LegalSection>

      <LegalSection title="Changes and contact">
        <p>
          We may update these terms; the date above shows the latest version, and continuing to use Forge after a change means you accept it. Questions: <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>.
        </p>
      </LegalSection>
    </LegalPage>
  );
}

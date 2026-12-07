import { Clapperboard, Columns3, KeyRound, Lock, MessagesSquare, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ContourArt } from "@/components/marketing/contour-art";
import { InviteLinkForm } from "@/components/marketing/invite-link-form";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-chrome";
import { SITE } from "@/lib/site";
import { getSession } from "@/server/auth/current";
import { listStudiosForUser } from "@/server/services/studios";

export const metadata: Metadata = {
  title: { absolute: "Forge: a private workspace for Roblox game studios" },
  description: "Forge is a private, invitation-only workspace where Roblox game studios plan work on boards and review video, image, audio and 3D files.",
  robots: { index: true, follow: true },
};

const FEATURES = [
  {
    icon: Columns3,
    title: "Boards built around review",
    text: "Cards hold the pieces of work, each with its own owner, reviewer, due date and review state. Switch between category, production, timeline and calendar views.",
  },
  {
    icon: Clapperboard,
    title: "Previews for game assets",
    text: "Watch video, view images, play audio and inspect Roblox meshes and UI right in the browser, and leave feedback on the exact revision.",
  },
  {
    icon: MessagesSquare,
    title: "Your team stays in sync",
    text: "Notifications by email, push and Discord, plus a Discord bot with team feeds and slash commands.",
  },
];

/** Signed-in people go straight to their studio; everyone else sees this page. */
export default async function RootPage() {
  const session = await getSession();
  if (session) {
    const studios = await listStudiosForUser(session.user.id);
    if (studios.length === 0) redirect("/onboarding");
    const last = studios.find((s) => s.id === session.user.lastStudioId) ?? studios[0]!;
    redirect(`/${last.slug}`);
  }

  return (
    <div className="relative isolate min-h-full overflow-x-clip">
      {/* Behind the hero: a soft glow and the contour lines, fading out before the "What's inside" section. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[1000px] overflow-hidden [mask-image:linear-gradient(to_bottom,black_70%,transparent)]">
        <div className="absolute -top-40 left-1/2 h-[520px] w-[920px] -translate-x-1/2 rounded-full bg-accent/15 blur-[120px]" />
        <ContourArt className="absolute -right-[520px] top-24 w-[960px] max-w-none opacity-40 sm:-right-[420px] sm:opacity-55 lg:-right-[300px] lg:top-6 lg:w-[1100px] lg:opacity-80 xl:-right-[160px] 2xl:-right-[40px]" />
      </div>

      <SiteHeader />

      <main id="main">
        <section className="mx-auto w-full max-w-6xl px-5 pb-16 pt-10 sm:px-8 sm:pb-24 sm:pt-16 lg:pt-24 short:pt-2 sm:short:pt-4">
          <p className="inline-flex items-center gap-2 rounded-full border border-border-strong/70 bg-surface/70 px-3 py-1 text-[12px] font-medium text-fg-muted backdrop-blur">
            <Lock className="size-3.5 text-accent" aria-hidden />
            Private workspace · Invitation only
          </p>
          <h1 className="mt-5 max-w-3xl text-[2.5rem] font-semibold leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl short:mt-3 sm:short:text-5xl lg:short:max-w-4xl lg:short:text-5xl">
            Production tracking for <span className="bg-gradient-to-r from-accent via-info to-stage-published bg-clip-text text-transparent">Roblox game studios</span>.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-fg-muted sm:text-lg short:mt-3 sm:short:text-base">
            Forge is where a studio plans its work on boards, reviews video, images, audio and 3D files, and keeps the whole team in sync. It isn&apos;t open to the public: you join when a studio invites you.
          </p>

          <div className="mt-9 w-full max-w-md short:mt-5 rounded-2xl border border-border-strong/60 bg-surface/80 p-5 shadow-lg backdrop-blur-md">
            <InviteLinkForm />
            <div className="mt-5 grid gap-1 border-t border-border pt-4 text-[13px] text-fg-muted">
              <p>
                Have an activation key?{" "}
                <Link href="/sign-up" className="font-medium text-accent underline-offset-2 hover:underline">
                  Create your account
                </Link>
              </p>
              <p>
                Already a member?{" "}
                <Link href="/sign-in" className="font-medium text-accent underline-offset-2 hover:underline">
                  Sign in
                </Link>
              </p>
            </div>
          </div>
        </section>

        <section id="about" className="mx-auto w-full max-w-6xl scroll-mt-6 px-5 pb-8 sm:px-8">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">What&apos;s inside</h2>
          <ul className="mt-6 grid gap-4 md:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="rounded-xl border border-border bg-surface/70 p-5 backdrop-blur">
                <span className="grid size-9 place-items-center rounded-lg bg-accent-soft text-accent">
                  <Icon className="size-[18px]" aria-hidden />
                </span>
                <h3 className="mt-4 text-[15px] font-semibold tracking-tight">{title}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-fg-muted">{text}</p>
              </li>
            ))}
          </ul>

          <div className="mt-6 grid gap-4 rounded-xl border border-border bg-surface/70 p-5 backdrop-blur sm:grid-cols-[auto_1fr] sm:items-start sm:gap-5 sm:p-6">
            <span className="grid size-9 place-items-center rounded-lg bg-accent-soft text-accent">
              <ShieldCheck className="size-[18px]" aria-hidden />
            </span>
            <div>
              <h3 className="text-[15px] font-semibold tracking-tight">Why is it private?</h3>
              <p className="mt-1.5 max-w-3xl text-[13.5px] leading-relaxed text-fg-muted">
                Studios share unreleased work here. A new studio needs a one-time activation key from the site operator, and everyone else joins through an invitation from a studio admin. Files are stored privately and are only reachable through short-lived, signed links. Read the{" "}
                <Link href="/privacy" className="text-accent underline-offset-2 hover:underline">
                  privacy policy
                </Link>{" "}
                or{" "}
                <Link href="/contact" className="text-accent underline-offset-2 hover:underline">
                  get in touch
                </Link>
                .
              </p>
              <p className="mt-3 text-[13px] leading-relaxed text-fg-muted">
                <KeyRound className="mr-2 inline size-4 align-[-3px] text-fg-subtle" aria-hidden />
                Want a studio of your own? Email{" "}
                <a href={`mailto:${SITE.contactEmail}`} className="font-medium text-accent underline-offset-2 hover:underline">
                  {SITE.contactEmail}
                </a>
                .
              </p>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

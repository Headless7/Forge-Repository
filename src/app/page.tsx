import { ArrowRight, Box, Check, ChevronRight, Eye, GitBranch, KeyRound, LayoutGrid, Lock, MessageSquare, ScrollText, ShieldCheck, Sparkles, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { CanvasVisual, DiscordVisual, ReviewVisual, RobloxVisual, SignedLinkVisual, ViewsVisual } from "@/components/marketing/feature-visuals";
import { InviteLinkForm } from "@/components/marketing/invite-link-form";
import { Eyebrow, SectionTitle, pillPrimary, pillSecondary, siteContainer, siteLink } from "@/components/marketing/layout";
import { LiveBoard } from "@/components/marketing/live-board";
import { Reveal, Spotlight } from "@/components/marketing/motion";
import { Pipeline } from "@/components/marketing/pipeline";
import { ProductTabs, type ProductTab } from "@/components/marketing/product-tabs";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-chrome";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";
import { getSession } from "@/server/auth/current";
import { listStudiosForUser } from "@/server/services/studios";

export const metadata: Metadata = {
  title: { absolute: "Forge: a private workspace for Roblox game studios" },
  description: "Forge is a private, invitation-only workspace where Roblox game studios plan work on boards and review video, image, audio and 3D files.",
  robots: { index: true, follow: true },
};

const rise = "animate-[site-rise_0.9s_cubic-bezier(0.16,1,0.3,1)_both]";
const HEADLINE = ["The", "production", "workspace", "for", "Roblox", "studios"];

const COMMANDS: Array<[string, string]> = [
  ["/mywork", "Your open work, overdue first."],
  ["/reviews", "Approve or request changes."],
  ["/card", "Find a card by key or title."],
  ["/due", "Deadlines in the coming days."],
  ["/newcard", "Create a card with an assignee."],
  ["/additem", "Add a checklist item."],
];

const PRIVACY = [
  { icon: Users, title: "Invitation only", text: "There is no public sign-up. People join through an invitation from a studio admin." },
  { icon: KeyRound, title: "Activation keys", text: "A new studio needs a one-time key from the site operator." },
  { icon: ShieldCheck, title: "Roles and private projects", text: "Owner, admin, manager, member and viewer. A project can be limited to the people on it." },
  { icon: ScrollText, title: "Audit log", text: "Role changes, invitations, access changes and deletions are recorded." },
];

/** One tab's pane: what it is on the left, the product on the right. */
function Pane({ color, title, text, points, children }: { color: string; title: string; text: ReactNode; points: string[]; children: ReactNode }) {
  return (
    <div className="grid gap-10 p-5 sm:p-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-14">
      <div className="lg:py-2">
        <h3 className="max-w-[18ch] text-[1.5rem] font-medium leading-[1.12] tracking-[-0.03em] text-balance sm:text-[1.875rem]">{title}</h3>
        <p className="mt-4 max-w-[48ch] text-[15px] leading-relaxed text-fg-muted">{text}</p>
        <ul className="mt-7 grid gap-3">
          {points.map((point) => (
            <li key={point} className="flex gap-3 text-[14px] leading-snug text-fg">
              <span className="mt-px flex size-[18px] shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: `color-mix(in srgb, ${color} 18%, transparent)`, color }}>
                <Check className="size-3" strokeWidth={3} aria-hidden />
              </span>
              {point}
            </li>
          ))}
        </ul>
      </div>
      <div className="min-w-0 self-center">{children}</div>
    </div>
  );
}

const TABS: ProductTab[] = [
  {
    id: "boards",
    label: "Boards",
    summary: "Category, production, timeline and calendar views of the same cards.",
    color: "#60a5fa",
    icon: <LayoutGrid aria-hidden />,
    panel: (
      <Pane
        color="#60a5fa"
        title="One board, four ways to read it"
        text="Cards hold the work and deliverables split it into pieces, each with its own owner, reviewer and due date. Switch views without moving anything; each person's choice is remembered."
        points={["Production stages: to-do, completed, published", "Dependencies between deliverables, drawn as arrows", "Checklists with one person and one day per item", "Milestones for the update each card ships in"]}
      >
        <div className="grid gap-3">
          <ViewsVisual />
          <CanvasVisual />
        </div>
      </Pane>
    ),
  },
  {
    id: "review",
    label: "Review",
    summary: "Notes on a frame, a point or a moment, then a decision on the revision.",
    color: "#f5a524",
    icon: <Eye aria-hidden />,
    panel: (
      <Pane
        color="#f5a524"
        title="Every revision gets a decision"
        text="Artists upload a revision and submit it. Reviewers leave notes on an exact frame, point or moment, then approve it or request changes. Earlier revisions and their notes stay as history."
        points={["Video with frame stepping, timeline notes and compare", "Images with notes pinned to a point", "Audio with a waveform and timestamped notes", "Resolving a note never approves anything by itself"]}
      >
        <ReviewVisual />
      </Pane>
    ),
  },
  {
    id: "roblox",
    label: "Roblox previews",
    summary: "Models, rigs, animations, effects and UI, opened in the browser.",
    color: "#a78bfa",
    icon: <Box aria-hidden />,
    panel: (
      <Pane
        color="#a78bfa"
        title="Roblox files, opened in the browser"
        text="Upload .rbxm, .rbxmx, .rbxl or .rbxlx files and review them like any other revision. Forge reads them with its own parser: scripts never run, and their source is never sent to the browser."
        points={["3D viewer with Explorer and Properties", "Animations played on Motor6D and bone rigs", "Particles, beams and trails", "ScreenGui and SurfaceGui drawn at real screen sizes", "A Fidelity panel lists anything approximated"]}
      >
        <RobloxVisual />
      </Pane>
    ),
  },
  {
    id: "discord",
    label: "Discord",
    summary: "Team feeds, direct messages and slash commands.",
    color: "#818cf8",
    icon: <MessageSquare aria-hidden />,
    panel: (
      <Pane
        color="#818cf8"
        title="Review without leaving Discord"
        text={
          <>
            Connect Discord once. Forge sends direct messages and posts team feeds to your server, and the commands act with your own permissions. Only you see the replies.
            <span className="mt-5 flex flex-wrap gap-1.5">
              {COMMANDS.map(([command, help]) => (
                <span key={command} title={help} className="rounded-md border border-white/10 bg-white/[0.03] px-2 font-mono text-[12.5px] leading-6 text-fg">
                  {command}
                </span>
              ))}
            </span>
          </>
        }
        points={["Reviewers approve or request changes from the message", "Feeds for submissions, decisions, releases and due dates", "Direct messages for whatever is yours"]}
      >
        <DiscordVisual />
      </Pane>
    ),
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
    <div data-theme="dark" className="site min-h-full overflow-x-clip bg-bg text-fg">
      <SiteHeader />

      <main id="main">
        {/* ── Hero ─────────────────────────────────────────────────────── */}
        <section aria-labelledby="hero-title" className="relative isolate">
          {/* Light from above, and a faint grid that fades out under it. */}
          <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-16 -z-10 h-[60rem] bg-[radial-gradient(55%_45%_at_50%_0%,rgba(255,255,255,0.1),transparent_70%)]" />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[44rem] [background-image:linear-gradient(to_right,rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.05)_1px,transparent_1px)] [background-size:72px_72px] [mask-image:radial-gradient(ellipse_65%_60%_at_50%_0%,black,transparent)]"
          />

          <div className={cn(siteContainer, "pt-14 sm:pt-20 lg:pt-24 short:pt-8 lg:short:pt-10")}>
            <h1
              id="hero-title"
              aria-label={HEADLINE.join(" ")}
              className="max-w-[56rem] text-[2.5rem] font-medium leading-[1.04] tracking-[-0.045em] text-balance sm:text-[3.5rem] lg:text-[4.5rem] short:text-[2.5rem] lg:short:text-[3.5rem]"
            >
              {HEADLINE.map((word, i) => (
                <span key={word} aria-hidden>
                  <span
                    className="inline-block animate-[site-word_1s_cubic-bezier(0.16,1,0.3,1)_both] bg-[linear-gradient(180deg,#ffffff_30%,#a3a7ae)] bg-clip-text pb-1 text-transparent"
                    style={{ animationDelay: `${80 + i * 70}ms` }}
                  >
                    {word}
                  </span>
                  {i < HEADLINE.length - 1 ? " " : null}
                </span>
              ))}
            </h1>

            <div className="mt-6 grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1fr)_auto] short:mt-4">
              <div className={cn(rise, "[animation-delay:450ms]")}>
                <p className="max-w-[50ch] text-[16px] leading-relaxed text-fg-muted sm:text-[18px] short:text-[16px]">
                  Plan work on boards, review video, audio and Roblox files in the browser, and keep the whole team in sync. Private, and open only to the people a studio invites.
                </p>
                <InviteLinkForm className="mt-8 max-w-[30rem] short:mt-5" />
                <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 pl-5 text-[14px] text-fg-subtle">
                  <p>
                    Already a member?{" "}
                    <Link href="/sign-in" className="inline-flex min-h-6 items-center gap-0.5 font-medium text-fg hover:underline">
                      Sign in <ChevronRight className="size-3.5" aria-hidden />
                    </Link>
                  </p>
                  <p>
                    Have an activation key?{" "}
                    <Link href="/sign-up" className="inline-flex min-h-6 items-center gap-0.5 font-medium text-fg hover:underline">
                      Create your account <ChevronRight className="size-3.5" aria-hidden />
                    </Link>
                  </p>
                </div>
              </div>

              <a
                href={`mailto:${SITE.contactEmail}`}
                className={cn(rise, "[animation-delay:550ms] group hidden h-fit items-center gap-3 self-start rounded-full py-1 text-[14px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white lg:inline-flex")}
              >
                <span aria-hidden className="relative flex size-2.5 items-center justify-center">
                  <span className="absolute size-2.5 animate-ping rounded-full bg-accent/50" />
                  <span className="size-1.5 rounded-full bg-accent" />
                </span>
                <span className="font-medium text-fg">Invitation only</span>
                <span className="inline-flex items-center gap-1 text-fg-muted transition-colors group-hover:text-fg">
                  Request a studio <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </span>
              </a>
            </div>
          </div>

          <div className={cn(siteContainer, rise, "mt-12 [animation-delay:650ms] sm:mt-16 short:mt-10")}>
            <LiveBoard />
          </div>
        </section>

        {/* ── About and the product, one tab at a time ─────────────────── */}
        <section id="about" aria-labelledby="about-title" className="scroll-mt-16">
          <div className={cn(siteContainer, "pb-24 pt-16 sm:pb-32 sm:pt-24")}>
            <h2 id="about-title" className="sr-only">
              About Forge
            </h2>
            <Reveal>
              <p className="max-w-[46rem] text-[1.625rem] font-medium leading-[1.2] tracking-[-0.03em] sm:text-[2.25rem]">
                Forge is where a studio&apos;s work lives, from the first upload to the published update.{" "}
                <span className="text-fg-subtle">Cards hold the work, every revision gets a decision, and everyone can see what is waiting on whom.</span>
              </p>
            </Reveal>
            <Reveal delay={100} className="mt-14">
              <Spotlight className="rounded-2xl">
                <ProductTabs tabs={TABS} label="What's in Forge" />
              </Spotlight>
            </Reveal>
          </div>
        </section>

        {/* ── Workflow ─────────────────────────────────────────────────── */}
        <section id="workflow" aria-labelledby="workflow-title" className="relative isolate scroll-mt-16 border-t border-white/[0.06]">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[34rem] bg-[radial-gradient(45%_50%_at_50%_0%,rgba(124,108,242,0.1),transparent_70%)]" />
          <div className={cn(siteContainer, "py-24 sm:py-32")}>
            <Reveal className="mx-auto flex max-w-[42rem] flex-col items-center text-center">
              <Eyebrow icon={GitBranch} color="#8d7ff5">
                Workflow
              </Eyebrow>
              <SectionTitle id="workflow-title" className="mt-4">
                From first upload to the published update
              </SectionTitle>
              <p className="mt-5 max-w-[50ch] text-[16px] leading-relaxed text-fg-muted">
                Every deliverable moves through the same review states, and a card can&apos;t be marked completed until its required pieces are approved. The board always shows where each piece is.
              </p>
            </Reveal>
            <div className="mt-16">
              <Pipeline />
            </div>
          </div>
        </section>

        {/* ── Private ──────────────────────────────────────────────────── */}
        <section id="private" aria-labelledby="private-title" className="relative isolate scroll-mt-16 border-t border-white/[0.06]">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[34rem] bg-[radial-gradient(45%_50%_at_50%_0%,rgba(46,194,126,0.07),transparent_70%)]" />
          <div className={cn(siteContainer, "py-24 sm:py-32")}>
            <Reveal className="mx-auto flex max-w-[44rem] flex-col items-center text-center">
              <Eyebrow icon={Lock} color="#2ec27e">
                Private by design
              </Eyebrow>
              <SectionTitle id="private-title" className="mt-4">
                Unreleased work stays inside the studio
              </SectionTitle>
              <p className="mt-5 max-w-[50ch] text-[16px] leading-relaxed text-fg-muted">
                Studios share work here before anyone else sees it, so nothing is public: no open sign-up, no public pages, and files are stored privately and only reachable through short-lived signed links.
              </p>
              <div className="mt-8 max-w-full">
                <SignedLinkVisual />
              </div>
            </Reveal>
            <ul className="mt-16 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {PRIVACY.map(({ icon: Icon, title, text }, i) => (
                <li key={title}>
                  <Reveal delay={i * 90} className="h-full">
                    <Spotlight className="h-full overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.015] transition-colors hover:border-white/15" color="46 194 126" strength={0.09}>
                      <div className="relative p-5 sm:p-6">
                        <span className="flex size-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03]">
                          <Icon className="size-[18px] text-fg-muted" aria-hidden />
                        </span>
                        <p className="mt-5 text-[15px] font-medium">{title}</p>
                        <p className="mt-1.5 text-[14px] leading-relaxed text-fg-muted">{text}</p>
                      </div>
                    </Spotlight>
                  </Reveal>
                </li>
              ))}
            </ul>
            <p className="mt-8 text-center text-[14px] text-fg-subtle">
              Read the{" "}
              <Link href="/privacy" className={siteLink}>
                privacy policy
              </Link>{" "}
              for what is stored and why.
            </p>
          </div>
        </section>

        {/* ── Closing ──────────────────────────────────────────────────── */}
        <section aria-labelledby="closing-title" className="relative isolate overflow-hidden border-t border-white/[0.06]">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-full bg-[radial-gradient(50%_70%_at_50%_100%,rgba(255,255,255,0.09),transparent_70%)]" />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 [background-image:linear-gradient(to_right,rgba(255,255,255,0.045)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.045)_1px,transparent_1px)] [background-size:72px_72px] [mask-image:radial-gradient(ellipse_55%_70%_at_50%_100%,black,transparent)]"
          />
          <Reveal className={cn(siteContainer, "flex flex-col items-center py-28 text-center sm:py-36")}>
            <Sparkles className="size-6 text-accent" aria-hidden />
            <SectionTitle id="closing-title" className="mt-5 sm:text-[3.25rem]">
              Got an invitation?
            </SectionTitle>
            <p className="mt-4 max-w-[46ch] text-[16px] leading-relaxed text-fg-muted">
              Paste the link from your email to join your studio. Want Forge for your own team? Write to{" "}
              <a href={`mailto:${SITE.contactEmail}`} className={cn(siteLink, "break-words")}>
                {SITE.contactEmail}
              </a>
              .
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <a href="#invite" className={pillPrimary}>
                Paste your invite link
                <ArrowRight className="size-4" aria-hidden />
              </a>
              <Link href="/sign-in" className={pillSecondary}>
                Sign in
              </Link>
            </div>
          </Reveal>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

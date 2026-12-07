"use client";

import {
  Bell,
  CalendarDays,
  ChartGantt,
  CheckSquare,
  ChevronDown,
  ChevronsUp,
  ChevronsUpDown,
  CircleAlert,
  CircleCheck,
  Columns3,
  Ellipsis,
  Eye,
  Flag,
  Gauge,
  House,
  LayoutPanelTop,
  ListFilter,
  type LucideIcon,
  MessageSquare,
  Music,
  PackageCheck,
  Paperclip,
  PersonStanding,
  Plus,
  Rocket,
  Search,
  Sparkles,
  SquareKanban,
  Box,
  Users,
  Workflow,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { StatePill } from "@/components/domain/state";
import { CARD_STATE_META } from "@/lib/card-meta";
import type { CardState } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Avatar, INES, JONAS, MARA, TEAM, THEO, type Person } from "./sample";

/**
 * The hero's board: a picture of a Forge board (sample data) where, every few seconds, someone on
 * the team submits, approves or uploads something, the card changes, and a notification arrives,
 * the way the real board updates live. Still with reduced motion, and paused off screen.
 */

interface Progress {
  approved: number;
  inReview: number;
  changes: number;
  inProgress: number;
  notStarted: number;
  withFiles: number;
}

interface PreviewCard {
  id: string;
  title: string;
  state: CardState;
  extra?: string;
  labels?: string[];
  stage?: "COMPLETED" | "PUBLISHED";
  version?: number;
  due?: { text: string; tone?: "overdue" | "today" };
  highPriority?: boolean;
  comments?: number;
  files?: number;
  checklist?: [done: number, total: number];
  openFeedback?: number;
  progress?: Progress;
  assignee?: Person;
}

type CardPatch = Partial<Pick<PreviewCard, "state" | "extra" | "stage" | "version">>;

interface PreviewColumn {
  name: string;
  icon: LucideIcon;
  color: string;
  count: number;
  cards: PreviewCard[];
}

const COLUMNS: PreviewColumn[] = [
  {
    name: "VFX",
    icon: Sparkles,
    color: "#a78bfa",
    count: 6,
    cards: [
      { id: "meteor", title: "Meteor strike VFX", state: "CHANGES_REQUESTED", extra: "2 unresolved", labels: ["Boss"], version: 2, due: { text: "Overdue", tone: "overdue" }, highPriority: true, comments: 6, assignee: MARA },
      { id: "frost", title: "Frost nova VFX", state: "IN_PROGRESS", labels: ["Unit"], version: 2, comments: 3, due: { text: "Dec 11" }, assignee: JONAS },
      { id: "heal", title: "Heal aura VFX", state: "APPROVED", stage: "PUBLISHED", labels: ["Unit"], version: 4, comments: 9, assignee: MARA },
      { id: "chain", title: "Chain lightning VFX", state: "IN_PROGRESS", labels: ["Unit"], version: 1, due: { text: "Dec 18" }, assignee: JONAS },
      { id: "portal", title: "Portal open and close", state: "NOT_SUBMITTED", due: { text: "Dec 22" }, assignee: MARA },
    ],
  },
  {
    name: "Animations",
    icon: PersonStanding,
    color: "#60a5fa",
    count: 4,
    cards: [
      {
        id: "golem",
        title: "Golem boss kit",
        state: "NEEDS_REVIEW",
        labels: ["Boss", "Event"],
        openFeedback: 1,
        progress: { approved: 2, inReview: 1, changes: 1, inProgress: 1, notStarted: 1, withFiles: 5 },
        comments: 12,
        checklist: [4, 7],
        due: { text: "Due today", tone: "today" },
        assignee: INES,
      },
      { id: "archer", title: "Archer attack set", state: "IN_PROGRESS", labels: ["Unit"], version: 1, checklist: [3, 5], due: { text: "Dec 16" }, assignee: THEO },
      { id: "idle", title: "Idle and walk cycle", state: "APPROVED", stage: "COMPLETED", labels: ["Unit"], version: 2, comments: 4, assignee: INES },
      { id: "emotes", title: "Victory emotes", state: "NOT_SUBMITTED", due: { text: "Jan 8" }, assignee: INES },
    ],
  },
  {
    name: "Models",
    icon: Box,
    color: "#34d399",
    count: 5,
    cards: [
      { id: "tower", title: "Crystal tower model", state: "APPROVED", labels: ["Tower"], version: 2, files: 1, checklist: [9, 9], assignee: THEO },
      { id: "golem-model", title: "Golem unit model", state: "NEEDS_REVIEW", labels: ["Boss"], version: 2, comments: 2, assignee: THEO },
      { id: "lobby", title: "Lobby map blockout", state: "NOT_SUBMITTED", labels: ["Map"], due: { text: "Dec 22" }, assignee: JONAS },
      { id: "archer-model", title: "Archer unit model", state: "APPROVED", stage: "PUBLISHED", labels: ["Unit"], version: 3, assignee: THEO },
    ],
  },
  {
    name: "UI",
    icon: LayoutPanelTop,
    color: "#facc15",
    count: 3,
    cards: [
      { id: "shop", title: "Shop redesign", state: "NEEDS_REVIEW", version: 3, comments: 5, files: 3, due: { text: "Dec 12" }, assignee: MARA },
      { id: "pass", title: "Battle pass screen", state: "APPROVED", stage: "COMPLETED", version: 2, comments: 7, assignee: JONAS },
      { id: "settings", title: "Settings menu", state: "NOT_SUBMITTED", due: { text: "Jan 5" }, assignee: MARA },
    ],
  },
  {
    name: "Sound",
    icon: Music,
    color: "#f472b6",
    count: 4,
    cards: [
      { id: "roar", title: "Boss roar SFX", state: "IN_PROGRESS", labels: ["Boss"], version: 1, comments: 2, assignee: INES },
      { id: "steps", title: "Footsteps pass", state: "IN_PROGRESS", version: 1, checklist: [2, 6], assignee: INES },
      { id: "clicks", title: "UI click sounds", state: "APPROVED", stage: "COMPLETED", version: 1, assignee: JONAS },
      { id: "music", title: "Lobby music loop", state: "NOT_SUBMITTED", due: { text: "Jan 12" }, assignee: INES },
    ],
  },
];

interface BoardEvent {
  card: string;
  by: Person;
  verb: string;
  object: string;
  patch: CardPatch;
  tone: CardState | "COMPLETED";
}

/** What the team does, in order; then the board starts over. */
const EVENTS: BoardEvent[] = [
  { card: "frost", by: JONAS, verb: "submitted", object: "Frost nova VFX · V3", patch: { state: "NEEDS_REVIEW", version: 3 }, tone: "NEEDS_REVIEW" },
  { card: "frost", by: MARA, verb: "approved", object: "Frost nova VFX · V3", patch: { state: "APPROVED" }, tone: "APPROVED" },
  { card: "roar", by: INES, verb: "uploaded", object: "Boss roar SFX · V2", patch: { version: 2 }, tone: "IN_PROGRESS" },
  { card: "shop", by: MARA, verb: "requested changes on", object: "Shop redesign · V3", patch: { state: "CHANGES_REQUESTED", extra: "2 unresolved" }, tone: "CHANGES_REQUESTED" },
  { card: "tower", by: THEO, verb: "marked completed", object: "Crystal tower model", patch: { stage: "COMPLETED" }, tone: "COMPLETED" },
];

const STEP_MS = 3400;

function toneColor(tone: BoardEvent["tone"]) {
  return tone === "COMPLETED" ? "var(--stage-completed)" : CARD_STATE_META[tone].color;
}

/** Every card's changes after the first `step` events. */
function patchesAt(step: number): Map<string, CardPatch> {
  const patches = new Map<string, CardPatch>();
  for (const event of EVENTS.slice(0, step)) patches.set(event.card, { ...patches.get(event.card), ...event.patch });
  return patches;
}

function Label({ children }: { children: ReactNode }) {
  return <span className="inline-flex h-[18px] items-center rounded bg-surface-4 px-1.5 text-[10.5px] font-semibold text-fg-muted">{children}</span>;
}

function StagePill({ stage }: { stage: "COMPLETED" | "PUBLISHED" }) {
  const Icon = stage === "COMPLETED" ? PackageCheck : Rocket;
  const color = stage === "COMPLETED" ? "var(--stage-completed)" : "var(--stage-published)";
  return (
    <span className="inline-flex h-5 shrink-0 items-center gap-1 rounded-md px-1.5 text-[10.5px] font-semibold [&_svg]:size-3" style={{ color, backgroundColor: `color-mix(in srgb, ${color} 15%, transparent)` }}>
      <Icon />
      {stage === "COMPLETED" ? "Completed" : "Published"}
    </span>
  );
}

function ProgressBar({ progress }: { progress: Progress }) {
  const total = progress.approved + progress.inReview + progress.changes + progress.inProgress + progress.notStarted;
  const segments: Array<[number, CardState]> = [
    [progress.approved, "APPROVED"],
    [progress.inReview, "NEEDS_REVIEW"],
    [progress.changes, "CHANGES_REQUESTED"],
    [progress.inProgress, "IN_PROGRESS"],
    [progress.notStarted, "NOT_SUBMITTED"],
  ];
  return (
    <div className="mt-2 grid gap-1">
      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-surface-4">
        {segments.map(([n, state]) => (n ? <span key={state} style={{ width: `${(n / total) * 100}%`, backgroundColor: CARD_STATE_META[state].color }} /> : null))}
      </div>
      <p className="flex flex-wrap gap-x-2 text-[11px] text-fg-muted">
        <span className="font-semibold text-state-approved">
          {progress.approved}/{total} approved
        </span>
        <span className="text-state-review">{progress.inReview} in review</span>
        <span className="text-state-changes">{progress.changes} changes</span>
        <span>
          {progress.withFiles}/{total} with files
        </span>
      </p>
    </div>
  );
}

function Tile({ card, flash }: { card: PreviewCard; flash: number | null }) {
  const meta = CARD_STATE_META[card.state];
  const attention = card.state === "CHANGES_REQUESTED" ? "ring-1 ring-state-changes/55" : card.state === "NEEDS_REVIEW" ? "ring-1 ring-state-review/45" : "";
  return (
    <div
      key={flash ?? "still"}
      className={cn("shrink-0 rounded-lg border border-l-[3px] border-border bg-surface-2 shadow-sm transition-[border-color] duration-500", attention, flash !== null && "animate-[site-flash_1.6s_ease-out]")}
      style={{ borderLeftColor: meta.color }}
    >
      <div className="p-2.5">
        {card.labels?.length ? (
          <div className="mb-1.5 flex flex-wrap gap-1">
            {card.labels.map((label) => (
              <Label key={label}>{label}</Label>
            ))}
          </div>
        ) : null}
        <p className="text-[13px] font-medium leading-snug text-fg">{card.title}</p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <StatePill state={card.state} size="sm" extra={card.extra} />
          {card.stage ? <StagePill stage={card.stage} /> : null}
          {card.openFeedback ? <span className="inline-flex h-5 items-center rounded-md border border-state-changes/40 px-1.5 text-[10.5px] font-semibold text-state-changes">{card.openFeedback} open feedback</span> : null}
        </div>
        {card.progress ? <ProgressBar progress={card.progress} /> : null}
        <div className="mt-2 flex items-center gap-2.5 text-[11px] text-fg-subtle">
          {card.highPriority ? <ChevronsUp className="size-3.5 text-state-review" strokeWidth={2.4} /> : null}
          {card.due ? (
            <span className={cn("inline-flex items-center gap-1 font-medium", card.due.tone === "overdue" ? "text-state-changes" : card.due.tone === "today" ? "text-state-review" : null)}>
              <CalendarDays className="size-3" />
              {card.due.text}
            </span>
          ) : null}
          {card.comments ? (
            <span className="inline-flex items-center gap-0.5">
              <MessageSquare className="size-3" /> {card.comments}
            </span>
          ) : null}
          {card.files ? (
            <span className="inline-flex items-center gap-0.5">
              <Paperclip className="size-3" /> {card.files}
            </span>
          ) : null}
          {card.checklist ? (
            <span className="inline-flex items-center gap-0.5">
              <CheckSquare className="size-3" /> {card.checklist[0]}/{card.checklist[1]}
            </span>
          ) : null}
          {card.version ? <span className="font-mono">V{card.version}</span> : null}
          <span className="flex-1" />
          {card.assignee ? (
            <span className="inline-flex items-center gap-1 text-fg-muted">
              <Avatar person={card.assignee} />
              <span>@{card.assignee.handle}</span>
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

const VIEWS: Array<[LucideIcon, boolean]> = [
  [Columns3, true],
  [Workflow, false],
  [ChartGantt, false],
  [CalendarDays, false],
];

function BoardBar({ reviews, changes }: { reviews: number; changes: number }) {
  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-border bg-surface/80 px-4 py-2">
      <span className="text-[17px] leading-none">🗼</span>
      <span className="whitespace-nowrap text-[15px] font-semibold tracking-tight">Tower Defense</span>
      <span className="text-fg-subtle">/</span>
      <span className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border-strong px-2 text-[13px] font-medium">
        <SquareKanban className="size-3.5 text-fg-muted" />
        Board
        <ChevronDown className="size-3.5 text-fg-muted" />
      </span>
      <span className="flex h-7 shrink-0 items-center rounded-md border border-border-strong bg-surface-3/60 p-0.5">
        {VIEWS.map(([Icon, active], i) => (
          <span key={i} className={cn("flex h-6 w-7 items-center justify-center rounded", active ? "bg-surface-4 text-fg" : "text-fg-muted")}>
            <Icon className="size-3.5" />
          </span>
        ))}
      </span>
      <span className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md border border-border-strong px-2 text-[13px] font-medium">
        <Flag className="size-3.5 text-fg-muted" />
        Update 4.0
        <ChevronDown className="size-3.5 text-fg-muted" />
      </span>
      <span className="relative flex size-2 shrink-0">
        <span className="absolute inset-0 animate-ping rounded-full bg-state-approved/60" />
        <span className="relative size-2 rounded-full bg-state-approved" />
      </span>
      <span className="flex-1" />
      <span className="inline-flex h-7 items-center gap-1 px-1.5 text-fg-muted">
        <Users className="size-4" />
        <span className="rounded bg-surface-4 px-1 text-[10.5px] font-semibold tabular-nums">4</span>
      </span>
      <span className="inline-flex h-7 items-center gap-1 px-1.5">
        <Eye className="size-4 text-state-review" />
        <span className="rounded bg-state-review/15 px-1 text-[10.5px] font-semibold tabular-nums text-state-review">{reviews}</span>
      </span>
      <span className="inline-flex h-7 items-center gap-1 px-1.5">
        <CircleAlert className="size-4 text-state-changes" />
        <span className="rounded bg-state-changes/15 px-1 text-[10.5px] font-semibold tabular-nums text-state-changes">{changes}</span>
      </span>
      <CircleCheck className="size-4 text-state-approved" />
      <span className="inline-flex items-center gap-1.5 text-[13px] text-fg-muted">
        <ListFilter className="size-4" />
        Filters
      </span>
      <span className="flex items-center -space-x-1.5">
        {TEAM.map((person) => (
          <Avatar key={person.handle} person={person} className="size-6 text-[10px] ring-2 ring-surface" />
        ))}
      </span>
      <span className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md bg-accent px-2.5 text-[13px] font-medium text-accent-fg">
        <Plus className="size-4" />
        Add card
      </span>
    </div>
  );
}

function NavRow({ icon: Icon, label, active, indent, badge }: { icon: LucideIcon | string; label: string; active?: boolean; indent?: boolean; badge?: ReactNode }) {
  return (
    <span className={cn("flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px]", active ? "bg-surface-3 font-medium text-fg" : "text-fg-muted", indent && "pl-7")}>
      {typeof Icon === "string" ? <span className="flex size-4 items-center justify-center text-[13px] leading-none">{Icon}</span> : <Icon className="size-4 shrink-0" />}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {badge}
    </span>
  );
}

function Sidebar({ unread }: { unread: number }) {
  return (
    <div className="hidden w-[232px] shrink-0 flex-col border-r border-border bg-surface md:flex">
      <div className="flex items-center gap-2 p-2">
        <span className="flex size-7 items-center justify-center rounded-md bg-surface-4 text-[14px]">🌙</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold">Lumen Studios</span>
          <span className="block text-[11px] text-fg-subtle">Owner</span>
        </span>
        <ChevronsUpDown className="size-3.5 text-fg-subtle" />
      </div>
      <div className="px-2">
        <span className="flex h-8 items-center gap-2 rounded-md border border-border bg-surface-2 px-2 text-[13px] text-fg-subtle">
          <Search className="size-4" />
          <span className="flex-1">Search</span>
          <span className="rounded border border-border-strong px-1 font-mono text-[10px] leading-4">/</span>
        </span>
      </div>
      <div className="mt-2 grid gap-0.5 px-2">
        <NavRow icon={House} label="Home" />
        <NavRow
          icon={Bell}
          label="Notifications"
          badge={
            <span key={unread} className="animate-[site-pop_0.5s_ease-out] rounded-full bg-accent px-1.5 text-[10.5px] font-semibold leading-4 text-accent-fg">
              {unread}
            </span>
          }
        />
        <NavRow icon={CalendarDays} label="My calendar" />
        <NavRow icon={Gauge} label="Dashboard" />
      </div>
      <p className="mb-1 mt-4 px-4 text-[11px] font-semibold uppercase tracking-wide text-fg-subtle">Projects</p>
      <div className="grid gap-0.5 px-2">
        <NavRow icon="🗼" label="Tower Defense" />
        <NavRow icon={SquareKanban} label="Board" active indent />
        <NavRow icon={SquareKanban} label="Assets" indent />
        <NavRow icon={Gauge} label="Dashboard" indent />
        <NavRow icon="🐞" label="Bugs" indent />
        <NavRow icon="✅" label="QA" indent />
        <NavRow icon="⚓" label="Pirate RPG" />
        <NavRow icon="🧪" label="Obby prototype" />
      </div>
    </div>
  );
}

function Toast({ event }: { event: BoardEvent }) {
  return (
    <div className="flex w-[19rem] max-w-[calc(100%-1.5rem)] animate-[site-toast_0.45s_cubic-bezier(0.16,1,0.3,1)] items-start gap-2.5 rounded-lg border border-white/10 bg-[#1b1c1f]/95 p-3 text-left shadow-[0_16px_40px_-8px_rgba(0,0,0,0.8)] backdrop-blur">
      <Avatar person={event.by} className="size-7 text-[11px]" />
      <div className="min-w-0 flex-1">
        <p className="text-[12.5px] leading-snug text-fg-muted">
          <span className="font-semibold text-fg">{event.by.name}</span> {event.verb}{" "}
          <span className="font-medium" style={{ color: toneColor(event.tone) }}>
            {event.object}
          </span>
        </p>
        <p className="mt-0.5 text-[11px] text-fg-subtle">just now · Tower Defense</p>
      </div>
    </div>
  );
}

/** A project board, in a window that crops it on the right; shown smaller on phones and tablets. */
export function LiveBoard() {
  const frameRef = useRef<HTMLDivElement>(null);
  // How many events have happened since the board started over; 0 is the board as first drawn.
  const [step, setStep] = useState(0);
  const [running, setRunning] = useState(false);

  // Only run while the board is on screen, the tab is visible and motion is welcome.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let onScreen = false;
    const update = () => setRunning(onScreen && document.visibilityState === "visible");
    const observer = new IntersectionObserver((entries) => {
      onScreen = entries.some((entry) => entry.isIntersecting);
      update();
    });
    observer.observe(frame);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setStep((s) => (s >= EVENTS.length ? 1 : s + 1)), STEP_MS);
    return () => window.clearInterval(timer);
  }, [running]);

  const patches = patchesAt(step);
  const latest = step > 0 ? EVENTS[step - 1]! : null;
  const columns = COLUMNS.map((column) => ({ ...column, cards: column.cards.map((card) => ({ ...card, ...patches.get(card.id) })) }));
  const all = columns.flatMap((column) => column.cards);
  const reviews = all.filter((card) => card.state === "NEEDS_REVIEW").length;
  const changes = all.filter((card) => card.state === "CHANGES_REQUESTED").length;

  return (
    <div className="relative">
      {/* The glow the window throws on the page behind it, and light running along its top edge. */}
      <div aria-hidden className="pointer-events-none absolute -inset-x-[8%] -top-40 -z-10 h-80 bg-[radial-gradient(50%_50%_at_50%_100%,rgba(255,255,255,0.1),transparent)]" />
      <div aria-hidden className="pointer-events-none absolute inset-x-3 -top-px z-20 h-px overflow-hidden">
        <div className="h-px w-1/4 animate-[site-beam_7s_linear_infinite] bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.9),transparent)]" />
      </div>
      <div
        ref={frameRef}
        role="img"
        aria-label="A Forge board with columns for VFX, Animations, Models, UI and Sound. Each card shows its review state, revision, due date and assignee, and the board updates as the team submits, approves and uploads work."
        data-theme="dark"
        className="relative h-[330px] overflow-hidden rounded-xl border border-white/10 bg-board shadow-[0_40px_120px_-30px_rgba(0,0,0,1)] [mask-image:linear-gradient(to_bottom,black_72%,transparent)] sm:h-[470px] lg:h-[640px]"
      >
        <div aria-hidden className="flex h-[532px] w-[1440px] origin-top-left scale-[0.62] select-none text-[14px] leading-[1.45] text-fg sm:h-[588px] sm:scale-[0.8] lg:h-[640px] lg:scale-100">
          <Sidebar unread={12 + step} />
          <div className="flex min-w-0 flex-1 flex-col">
            <BoardBar reviews={reviews} changes={changes} />
            <div className="flex items-start gap-3 p-3">
              {columns.map((column) => {
                const Icon = column.icon;
                return (
                  <div key={column.name} className="flex w-[280px] shrink-0 flex-col rounded-xl border border-t-2 border-border bg-surface/85" style={{ borderTopColor: column.color }}>
                    <div className="flex items-center gap-1.5 px-2.5 pb-1.5 pt-2">
                      <Icon className="size-4 shrink-0" style={{ color: column.color }} />
                      <span className="text-[13px] font-semibold">{column.name}</span>
                      <span className="rounded-full bg-surface-4 px-1.5 text-[11px] font-medium tabular-nums text-fg-muted">{column.count}</span>
                      <span className="flex-1" />
                      <Plus className="size-4 text-fg-muted" />
                      <Ellipsis className="ml-1.5 size-4 text-fg-muted" />
                    </div>
                    <div className="flex flex-col gap-2 px-2 pb-2">
                      {column.cards.map((card) => (
                        <Tile key={card.id} card={card} flash={latest?.card === card.id ? step : null} />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        {latest ? (
          <div aria-hidden className="absolute right-3 top-12 z-10 flex justify-end sm:top-14 lg:right-4 lg:top-16">
            <Toast key={step} event={latest} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

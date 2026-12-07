import { Box, CalendarDays, ChartGantt, Check, CircleAlert, Columns3, Eye, Film, Lock, type LucideIcon, Play, Sparkles, Timer, Workflow } from "lucide-react";
import { StatePill } from "@/components/domain/state";
import type { ReactNode } from "react";
import { CARD_STATE_META } from "@/lib/card-meta";
import type { CardState } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Avatar, INES, JONAS, MARA, type Person } from "./sample";
import { ForgeMark } from "./site-chrome";

/**
 * Small pictures of single features for the public site. They are decorative (aria-hidden): the
 * text beside each one says what it shows. Sample data throughout.
 */

const panel = "rounded-lg border border-white/[0.08] bg-surface";

/* ── Views ──────────────────────────────────────────────────────────────── */

const VIEW_TABS: Array<[LucideIcon, string, boolean]> = [
  [Columns3, "Category", false],
  [Workflow, "Production", false],
  [ChartGantt, "Timeline", true],
  [CalendarDays, "Calendar", false],
];

const TIMELINE: Array<[title: string, state: CardState, start: number, end: number]> = [
  ["Meteor strike VFX", "CHANGES_REQUESTED", 4, 46],
  ["Golem boss kit", "NEEDS_REVIEW", 18, 82],
  ["Shop redesign", "IN_PROGRESS", 30, 64],
  ["Boss roar SFX", "APPROVED", 0, 30],
  ["Lobby map", "NOT_SUBMITTED", 52, 96],
];

const DAYS = ["Mo 8", "Tu 9", "We 10", "Th 11", "Fr 12", "Mo 15", "Tu 16"];

export function ViewsVisual() {
  return (
    <div aria-hidden className={cn(panel, "p-3")}>
      <div className="flex w-fit max-w-full items-center gap-0.5 overflow-hidden rounded-md border border-white/10 bg-surface-3/70 p-0.5">
        {VIEW_TABS.map(([Icon, label, active]) => (
          <span key={label} className={cn("flex h-7 items-center gap-1.5 rounded px-2 text-[12.5px]", active ? "bg-surface-4 font-medium text-fg" : "text-fg-muted")}>
            <Icon className="size-3.5 shrink-0" />
            <span className={active ? undefined : "hidden min-[420px]:inline"}>{label}</span>
          </span>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-[6.5rem_minmax(0,1fr)] text-[11.5px]">
        <span />
        <div className="relative flex justify-between pb-1.5 font-mono text-[10px] text-fg-subtle">
          {DAYS.map((day) => (
            <span key={day} className="w-0 whitespace-nowrap first:w-auto last:w-auto">
              {day}
            </span>
          ))}
        </div>
        {TIMELINE.map(([title, state, start, end]) => (
          <div key={title} className="contents">
            <span className="truncate border-t border-white/[0.06] py-2 pr-2 text-fg-muted">{title}</span>
            <div className="relative border-t border-white/[0.06]">
              <span
                className="absolute inset-y-1.5 rounded-[4px] border-l-[3px]"
                style={{ left: `${start}%`, width: `${end - start}%`, borderLeftColor: CARD_STATE_META[state].color, backgroundColor: `color-mix(in srgb, ${CARD_STATE_META[state].color} 22%, transparent)` }}
              />
            </div>
          </div>
        ))}
        <span />
        <div className="relative h-0">
          {/* Today */}
          <span className="absolute bottom-0 left-[40%] h-[11.5rem] w-px bg-accent" />
        </div>
      </div>
    </div>
  );
}

/* ── Canvas ─────────────────────────────────────────────────────────────── */

interface CanvasNode {
  x: number;
  y: number;
  title: string;
  detail: string;
  state: CardState;
}

const NODES: Record<string, CanvasNode> = {
  model: { x: 10, y: 14, title: "Golem model", detail: "V3 · Approved", state: "APPROVED" },
  rig: { x: 10, y: 120, title: "Golem rig", detail: "V2 · Approved", state: "APPROVED" },
  slam: { x: 160, y: 67, title: "Slam animation", detail: "V2 · Needs review", state: "NEEDS_REVIEW" },
  vfx: { x: 310, y: 14, title: "Ground slam VFX", detail: "Waiting on 1", state: "IN_PROGRESS" },
  sfx: { x: 310, y: 120, title: "Slam SFX", detail: "Not submitted", state: "NOT_SUBMITTED" },
};
const NODE_W = 124;
const NODE_H = 46;

function edge(from: CanvasNode, to: CanvasNode) {
  const x1 = from.x + NODE_W;
  const y1 = from.y + NODE_H / 2;
  const x2 = to.x - 4;
  const y2 = to.y + NODE_H / 2;
  const mid = (x1 + x2) / 2;
  return `M${x1} ${y1} C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`;
}

export function CanvasVisual() {
  return (
    <div aria-hidden className={cn(panel, "bg-[radial-gradient(rgba(255,255,255,0.07)_1px,transparent_1px)] bg-[length:14px_14px] p-3")}>
      <svg viewBox="0 0 444 180" className="block h-auto w-full" style={{ fontFamily: "var(--font-sans)" }}>
        <defs>
          <marker id="forge-arrow-grey" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0 0 L8 4 L0 8 z" fill="#5d6169" />
          </marker>
          <marker id="forge-arrow-amber" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0 0 L8 4 L0 8 z" fill="#f5a524" />
          </marker>
        </defs>
        <path d={edge(NODES.model!, NODES.slam!)} stroke="#5d6169" strokeWidth="1.5" fill="none" markerEnd="url(#forge-arrow-grey)" />
        <path d={edge(NODES.rig!, NODES.slam!)} stroke="#5d6169" strokeWidth="1.5" fill="none" markerEnd="url(#forge-arrow-grey)" />
        <path d={edge(NODES.slam!, NODES.vfx!)} stroke="#f5a524" strokeWidth="1.8" fill="none" markerEnd="url(#forge-arrow-amber)" />
        <path d={`M${NODES.vfx!.x + NODE_W / 2} ${NODES.vfx!.y + NODE_H + 2} L${NODES.sfx!.x + NODE_W / 2} ${NODES.sfx!.y - 2}`} stroke="#7f848d" strokeWidth="1.4" strokeDasharray="4 4" fill="none" />
        {Object.values(NODES).map((node) => {
          const color = CARD_STATE_META[node.state].color;
          return (
            <g key={node.title} transform={`translate(${node.x} ${node.y})`}>
              <rect width={NODE_W} height={NODE_H} rx="8" fill="#141517" stroke={node.state === "NEEDS_REVIEW" ? "#f5a524" : "#2e2f34"} strokeOpacity={node.state === "NEEDS_REVIEW" ? 0.7 : 1} />
              <rect x="0.5" y="8" width="3" height={NODE_H - 16} rx="1.5" fill={color} />
              <text x="12" y="20" fontSize="11.5" fontWeight="600" fill="#f7f8f8">
                {node.title}
              </text>
              <circle cx="15" cy="32" r="3" fill={color} />
              <text x="23" y="35.5" fontSize="10" fill="#9ca0a8">
                {node.detail}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-fg-subtle">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded bg-state-review" /> Still blocking
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded bg-[#5d6169]" /> Dependency met
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-4 border-t border-dashed border-fg-subtle" /> Related
        </span>
      </div>
    </div>
  );
}

/* ── Review ─────────────────────────────────────────────────────────────── */

const REVISIONS: Array<{ version: string; state: CardState; note: string; when: string; current?: boolean }> = [
  { version: "V1", state: "CHANGES_REQUESTED", note: "4 notes, all resolved", when: "Dec 2" },
  { version: "V2", state: "CHANGES_REQUESTED", note: "3 notes, all resolved", when: "Dec 5" },
  { version: "V3", state: "NEEDS_REVIEW", note: "Submitted 2 hours ago", when: "Today", current: true },
];

function TimeChip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-5 items-center gap-1 rounded bg-state-changes/15 px-1.5 font-mono text-[11px] font-semibold text-state-changes">
      <Timer className="size-3" />
      {children}
    </span>
  );
}

function ReviewNote({ person, time, resolved, children }: { person: Person; time: string; resolved?: boolean; children: ReactNode }) {
  return (
    <div className="flex gap-2.5 py-2.5">
      <Avatar person={person} className="size-6 text-[10px]" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[12.5px] font-semibold">{person.name}</span>
          <TimeChip>{time}</TimeChip>
          {resolved ? (
            <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-state-approved">
              <Check className="size-3" />
              Resolved
            </span>
          ) : null}
        </p>
        <p className={cn("mt-1 text-[13px] leading-snug", resolved ? "text-fg-muted" : "text-fg")}>{children}</p>
      </div>
    </div>
  );
}

/** A card in review: the decision waiting on the reviewer, every revision so far, and the notes on this one. */
export function ReviewVisual() {
  return (
    <div aria-hidden className="@container overflow-hidden rounded-xl border border-white/10 bg-surface text-fg shadow-[0_30px_80px_-30px_rgba(0,0,0,1)]">
      <div className="flex items-center gap-2.5 border-b border-white/[0.07] px-4 py-2.5">
        <span className="rounded-md bg-surface-3 px-1.5 font-mono text-[11px] leading-6 text-fg-muted">TD-7</span>
        <span className="inline-flex min-w-0 items-center gap-1.5 text-[13px] text-fg-muted">
          <Sparkles className="size-4 shrink-0 text-[#a78bfa]" />
          <span className="truncate font-medium text-fg">Frost nova VFX</span>
        </span>
        <span className="flex-1" />
        <StatePill state="NEEDS_REVIEW" size="sm" />
      </div>

      <div className="grid gap-4 p-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 rounded-lg border border-state-review/50 bg-state-review/[0.07] px-3 py-2.5">
          <Eye className="size-[18px] shrink-0 text-state-review" />
          <div className="min-w-0 flex-1 basis-44">
            <p className="text-[13.5px] font-semibold text-state-review">Waiting for review · V3</p>
            <p className="flex flex-wrap items-center gap-x-1.5 text-[12px] text-fg-muted">
              <Avatar person={JONAS} className="size-4 text-[8px]" />
              Submitted by Jonas Weber
              <span className="text-state-changes">· 1 open feedback</span>
            </p>
          </div>
          <span className="flex items-center gap-2">
            <span className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md border border-state-changes/60 px-2.5 text-[12.5px] font-medium text-state-changes">
              <CircleAlert className="size-3.5" />
              Request changes
            </span>
            <span className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md bg-state-approved px-2.5 text-[12.5px] font-medium text-white">
              <Check className="size-3.5" />
              Approve
            </span>
          </span>
        </div>

        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-fg-subtle">Revisions</p>
          <ol className="relative mt-3 grid grid-cols-3 gap-3">
            <span className="absolute left-2 right-[calc(33%-0.5rem)] top-[7px] h-px bg-white/10" />
            {REVISIONS.map((revision) => {
              const color = CARD_STATE_META[revision.state].color;
              return (
                <li key={revision.version} className="relative min-w-0">
                  <span className="relative flex size-[15px] items-center justify-center">
                    {revision.current ? <span className="absolute inset-0 animate-ping rounded-full opacity-60" style={{ backgroundColor: color }} /> : null}
                    <span className="relative size-[11px] rounded-full border-2 border-surface" style={{ backgroundColor: color }} />
                  </span>
                  <p className="mt-2 flex items-center gap-1.5">
                    <span className="font-mono text-[13px] font-semibold">{revision.version}</span>
                    <span className="text-[11.5px] text-fg-subtle">{revision.when}</span>
                  </p>
                  <p className="mt-0.5 truncate text-[12px] font-medium" style={{ color }}>
                    {CARD_STATE_META[revision.state].label}
                  </p>
                  <p className="truncate text-[11.5px] text-fg-muted">{revision.note}</p>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="flex items-center gap-3 rounded-lg border border-accent/50 bg-accent-soft/40 px-3 py-2">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-surface-4 text-fg-muted">
            <Film className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold">frost_nova_v3.mp4</p>
            <p className="truncate text-[11.5px] text-fg-muted">Video · 1920×1080 · 00:04.00 · 3 notes</p>
          </div>
          <span className="text-[11.5px] font-medium text-accent-hover">Viewing</span>
        </div>

        <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
          <ReviewNote person={MARA} time="00:01.20">
            The ring reads too thin on phones. Thicken it and hold it four frames longer.
          </ReviewNote>
          <ReviewNote person={MARA} time="00:02.28" resolved>
            Shards clip through the floor.
          </ReviewNote>
        </div>
      </div>
    </div>
  );
}

/* ── Roblox ─────────────────────────────────────────────────────────────── */

const EXPLORER: Array<[depth: number, name: string, kind: string, color: string]> = [
  [0, "Workspace", "", "#9ca0a8"],
  [1, "GolemRig", "Model", "#60a5fa"],
  [2, "HumanoidRootPart", "Part", "#9ca0a8"],
  [2, "UpperTorso", "MeshPart", "#a78bfa"],
  [2, "Head", "MeshPart", "#a78bfa"],
  [2, "Humanoid", "Humanoid", "#34d399"],
  [2, "Slam", "KeyframeSequence", "#f472b6"],
];

const PROPERTIES: Array<[string, ReactNode]> = [
  ["ClassName", "MeshPart"],
  ["Size", "2.4, 1.9, 1.2"],
  ["Material", "SmoothPlastic"],
  [
    "Color",
    <span key="color" className="inline-flex items-center gap-1.5">
      <span className="size-2.5 rounded-[2px] bg-[#7c8aa5]" />
      124, 138, 165
    </span>,
  ],
  ["Transparency", "0"],
  ["Anchored", "false"],
];

const JOINTS: Array<[name: string, keys: number[]]> = [
  ["Root", [0, 30, 62, 100]],
  ["Waist", [0, 22, 48, 74, 100]],
  ["LeftShoulder", [0, 36, 58, 100]],
  ["RightShoulder", [0, 18, 40, 66, 100]],
];

function PanelTitle({ children }: { children: ReactNode }) {
  return <p className="border-b border-white/[0.06] px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-fg-subtle">{children}</p>;
}

/** The Roblox file viewer's panels for a rig: Explorer, Properties, the animation timeline and Fidelity. */
export function RobloxVisual() {
  return (
    <div aria-hidden className="overflow-hidden rounded-xl border border-white/10 bg-surface text-fg shadow-[0_30px_80px_-30px_rgba(0,0,0,1)]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-white/[0.07] px-4 py-2.5">
        <span className="inline-flex min-w-0 items-center gap-1.5 font-mono text-[12px]">
          <Box className="size-4 shrink-0 text-[#a78bfa]" />
          <span className="truncate">golem_rig.rbxm</span>
        </span>
        <span className="text-[12px] text-fg-subtle">Model · 40 instances</span>
        <span className="flex-1" />
        <span className="flex h-7 items-center rounded-md border border-white/10 bg-surface-3/70 p-0.5 text-[12px]">
          <span className="rounded bg-surface-4 px-2 leading-6 font-medium">3D</span>
          <span className="px-2 leading-6 text-fg-muted">UI</span>
        </span>
      </div>

      <div className="grid border-b border-white/[0.07] min-[520px]:grid-cols-2">
        <div className="min-w-0 border-white/[0.07] min-[520px]:border-r">
          <PanelTitle>Explorer</PanelTitle>
          <div className="p-1.5 font-mono text-[11.5px]">
            {EXPLORER.map(([depth, name, kind, color]) => (
              <p key={name} className={cn("flex items-center gap-1.5 rounded px-1 leading-6", name === "UpperTorso" && "bg-accent-soft")} style={{ paddingLeft: `${depth * 12 + 4}px` }}>
                <span className="size-2 shrink-0 rounded-[2px]" style={{ backgroundColor: color }} />
                <span className="truncate">{name}</span>
                {kind ? <span className="ml-auto shrink-0 pl-2 text-[10.5px] text-fg-subtle">{kind}</span> : null}
              </p>
            ))}
          </div>
        </div>
        <div className="hidden min-w-0 min-[520px]:block">
          <PanelTitle>Properties · UpperTorso</PanelTitle>
          <dl className="p-1.5 text-[12px]">
            {PROPERTIES.map(([name, value]) => (
              <div key={name} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2 rounded px-1.5 leading-6 odd:bg-white/[0.02]">
                <dt className="truncate text-fg-muted">{name}</dt>
                <dd className="truncate font-mono text-[11.5px]">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="px-4 py-3">
        <p className="flex flex-wrap items-center gap-x-2 text-[12px]">
          <Play className="size-3.5 fill-current" />
          <span className="font-semibold">Slam</span>
          <span className="text-fg-subtle">KeyframeSequence · 1.60 s · looped</span>
        </p>
        <div className="relative mt-2.5 grid grid-cols-[7rem_minmax(0,1fr)] text-[11.5px]">
          <span />
          <div className="flex justify-between pb-1 font-mono text-[10px] text-fg-subtle">
            {["0.0", "0.4", "0.8", "1.2", "1.6"].map((t) => (
              <span key={t}>{t}</span>
            ))}
          </div>
          {JOINTS.map(([name, keys]) => (
            <div key={name} className="contents">
              <span className="truncate border-t border-white/[0.05] py-1.5 font-mono text-fg-muted">{name}</span>
              <div className="relative border-t border-white/[0.05]">
                {keys.map((key) => (
                  <span key={key} className="absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[1px] bg-[#f472b6]" style={{ left: `${key}%` }} />
                ))}
              </div>
            </div>
          ))}
          <div className="pointer-events-none absolute bottom-0 left-[7rem] right-0 top-5">
            <span className="absolute inset-y-0 w-px animate-[site-travel-x_3.2s_linear_infinite] bg-accent shadow-[0_0_8px_1px_var(--accent)]" />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.07] px-4 py-2.5 text-[11.5px]">
        <span className="font-semibold uppercase tracking-wide text-fg-subtle">Fidelity</span>
        <span className="rounded-md bg-state-approved/15 px-1.5 font-medium leading-5 text-state-approved">38 rendered</span>
        <span className="rounded-md bg-state-review/15 px-1.5 font-medium leading-5 text-state-review">2 approximated</span>
        <span className="rounded-md bg-white/[0.05] px-1.5 font-medium leading-5 text-fg-muted">0 not shown</span>
      </div>
    </div>
  );
}

/* ── Discord ────────────────────────────────────────────────────────────── */

function DiscordButton({ tone, children }: { tone: "green" | "red" | "grey"; children: ReactNode }) {
  const colors = { green: "bg-[#248046]", red: "bg-[#da373c]", grey: "bg-[#4e5058]" } as const;
  return <span className={cn("inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-[4px] px-3 text-[13px] font-medium text-white", colors[tone])}>{children}</span>;
}

function ReviewEmbed({ title, by, detail, color }: { title: string; by: Person; detail: string; color: string }) {
  return (
    <div className="mt-2 max-w-[30rem] rounded-[4px] border-l-4 bg-[#2b2d31] p-3" style={{ borderLeftColor: color }}>
      <p className="text-[14px] font-semibold text-[#00a8fc]">{title}</p>
      <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[13px] text-[#dbdee1]">
        <Avatar person={by} className="size-4 text-[8px]" />
        Submitted by {by.name}
      </p>
      <p className="mt-0.5 text-[13px] text-[#b5bac1]">{detail}</p>
    </div>
  );
}

/** What someone sees in Discord after running /reviews: Forge's reply, visible only to them. */
export function DiscordVisual() {
  return (
    <div aria-hidden className="overflow-hidden rounded-xl border border-white/10 bg-[#313338] text-[#dbdee1] shadow-[0_40px_120px_-30px_rgba(0,0,0,1)]">
      <div className="flex items-center gap-2 border-b border-black/30 px-4 py-3 text-[14px]">
        <span className="text-[20px] leading-none text-[#80848e]">#</span>
        <span className="font-semibold text-white">production</span>
        <span className="ml-2 hidden truncate border-l border-white/10 pl-3 text-[13px] text-[#b5bac1] min-[480px]:inline">Reviews, approvals and deadlines from Forge</span>
      </div>
      <div className="px-4 pb-5 pt-4">
        <p className="flex items-center gap-1.5 pl-12 text-[13px] text-[#b5bac1]">
          <Avatar person={MARA} className="size-4 text-[8px]" />
          <span className="font-medium text-[#dbdee1]">Mara</span> used <span className="rounded bg-[#5865f2]/30 px-1 text-[#c9cdfb]">/reviews</span>
        </p>
        <div className="mt-1.5 flex gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#1e1f22]">
            <ForgeMark className="size-6" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-x-1.5">
              <span className="text-[15px] font-medium text-white">Forge</span>
              <span className="rounded-[3px] bg-[#5865f2] px-1 text-[10px] font-semibold leading-4 text-white">APP</span>
              <span className="text-[12px] text-[#949ba4]">Today at 14:32</span>
            </p>
            <p className="mt-0.5 text-[15px]">2 items are waiting for your review.</p>
            <ReviewEmbed title="Frost nova VFX · V3" by={JONAS} detail="Due Thu, Dec 11 · 1 open feedback" color="#f5a524" />
            <div className="mt-2 flex flex-wrap gap-2">
              <DiscordButton tone="green">
                <Check className="size-4" /> Approve
              </DiscordButton>
              <DiscordButton tone="red">Request changes</DiscordButton>
              <DiscordButton tone="grey">Open in Forge</DiscordButton>
            </div>
            <ReviewEmbed title="Boss roar SFX · V2" by={INES} detail="Part of Golem boss kit · due today" color="#f5a524" />
            <p className="mt-2.5 flex items-center gap-1.5 text-[12px] text-[#949ba4]">
              <Eye className="size-3.5" />
              Only you can see this
              <span className="text-[#00a8fc]">· Dismiss message</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Privacy ────────────────────────────────────────────────────────────── */

/** A file link as Forge hands it out: signed, and only valid for a few hours (see bucketedExpiry). */
export function SignedLinkVisual() {
  return (
    <div aria-hidden className="inline-flex max-w-full items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] py-1.5 pl-3 pr-1.5 font-mono text-[12px] text-fg-muted">
      <Lock className="size-3.5 shrink-0 text-state-approved" />
      <span className="truncate">
        /files/frost_nova_v3.mp4<span className="text-fg-subtle">?expires=…&amp;signature=…</span>
      </span>
      <span className="shrink-0 rounded-full bg-state-approved/15 px-2 font-sans text-[11px] font-medium leading-5 text-state-approved">Signed · expires</span>
    </div>
  );
}

"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ArchiveRestore, ChevronDown, Copy, Lock, MoreHorizontal, Plus, Rows3, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { qk, useRpcMutation } from "@/lib/queries";
import { rpc } from "@/lib/rpc-client";
import { readableTextColor, type TierListIndexDTO, type TierListSummaryDTO } from "@/lib/tier-lists";
import { cn, timeAgo } from "@/lib/utils";
import { useRealtimeProject } from "../realtime";
import { Button } from "../ui/button";
import { EmptyState } from "../ui/controls";
import { ConfirmDialog } from "../ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../ui/menu";
import { CreateTierListDialog, DuplicateDialog } from "./tier-list-dialogs";

/** The project's tier lists, newest change first, each with a small picture of its top tiers. */
export function TierListIndex({ initial, studioSlug, projectSlug }: { initial: TierListIndexDTO; studioSlug: string; projectSlug: string }) {
  const projectId = initial.project.id;
  useRealtimeProject(projectId);
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: qk.tierLists(projectId), queryFn: () => rpc("tierList.index", { projectId }), initialData: initial, staleTime: 10_000 });
  const base = `/${studioSlug}/${projectSlug}/t`;
  const [creating, setCreating] = useState(false);
  const [duplicating, setDuplicating] = useState<TierListSummaryDTO | null>(null);
  const [deleting, setDeleting] = useState<TierListSummaryDTO | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: qk.tierLists(projectId) });

  const archive = useRpcMutation("tierList.update", {
    onSuccess: (saved) => {
      refresh();
      toast.success(saved.archived ? `Archived ${saved.name}` : `Restored ${saved.name}`, saved.archived ? { action: { label: "Undo", onClick: () => archive.mutate({ listId: saved.id, archived: false }) } } : undefined);
    },
  });
  const remove = useRpcMutation("tierList.delete", {
    onSuccess: () => {
      setDeleting(null);
      refresh();
      toast.success("Tier list deleted");
    },
  });

  const live = data.lists.filter((l) => !l.archived);
  const archived = data.lists.filter((l) => l.archived);

  const card = (l: TierListSummaryDTO) => (
    <li key={l.id} className="group relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-surface-2 transition-colors hover:border-border-strong">
      <Link href={`${base}/${l.slug}`} className="flex min-w-0 flex-1 flex-col outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent">
        <div className={cn("grid gap-px bg-black p-px", l.archived && "opacity-60")} aria-hidden>
          {l.preview.length ? (
            l.preview.map((t, i) => (
              <div key={i} className="flex h-9 min-w-0 bg-[#1a1a17]">
                <span className="flex w-10 shrink-0 items-center justify-center truncate px-0.5 text-[12px] font-bold" style={{ background: t.color, color: readableTextColor(t.color) }}>
                  {t.label}
                </span>
                <span className="flex min-w-0 gap-px overflow-hidden p-px">
                  {t.items.map((it, j) =>
                    it.url ? (
                      <img key={j} src={it.url} alt="" loading="lazy" decoding="async" className="size-[34px] shrink-0 object-cover" />
                    ) : (
                      <span key={j} className="flex size-[34px] shrink-0 items-center justify-center overflow-hidden px-0.5 text-center text-[8px] font-semibold leading-tight" style={{ background: it.color ?? "#2a2a2e", color: readableTextColor(it.color ?? "#2a2a2e") }}>
                        {it.name.slice(0, 18)}
                      </span>
                    ),
                  )}
                </span>
              </div>
            ))
          ) : (
            <div className="flex h-36 items-center justify-center bg-[#1a1a17] text-[12px] text-white/40">No tiers</div>
          )}
        </div>
        <div className="grid min-w-0 gap-0.5 p-3 pr-10">
          <span className="flex min-w-0 items-center gap-1.5 text-[14px] font-medium">
            <span className="truncate">{l.name}</span>
            {l.editAccess === "CREATOR" ? <Lock className="size-3 shrink-0 text-fg-subtle" aria-label="Locked" /> : null}
          </span>
          {l.description ? <span className="line-clamp-2 text-[12px] text-fg-muted">{l.description}</span> : null}
          <span className="text-[12px] text-fg-subtle">
            {l.tierCount} {l.tierCount === 1 ? "tier" : "tiers"} · {l.rankedCount} of {l.itemCount} ranked · <time suppressHydrationWarning>{timeAgo(l.updatedAt)}</time>
          </span>
        </div>
      </Link>
      {data.canCreate || l.permissions.canManage ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`More for ${l.name}`} className="absolute bottom-2.5 right-2">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            {data.canCreate ? (
              <DropdownMenuItem onSelect={() => setDuplicating(l)}>
                <Copy /> Duplicate…
              </DropdownMenuItem>
            ) : null}
            {l.permissions.canManage ? (
              <>
                <DropdownMenuItem onSelect={() => archive.mutate({ listId: l.id, archived: !l.archived })}>
                  {l.archived ? <ArchiveRestore /> : <Archive />} {l.archived ? "Restore" : "Archive"}
                </DropdownMenuItem>
                {l.archived ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem destructive onSelect={() => setDeleting(l)}>
                      <Trash2 /> Delete permanently…
                    </DropdownMenuItem>
                  </>
                ) : null}
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </li>
  );

  return (
    <div className="scrollbar-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl px-4 py-6 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[12px] text-fg-subtle">
              <Link href={`/${studioSlug}/${projectSlug}`} className="hover:text-fg">
                {data.project.icon} {data.project.name}
              </Link>
            </p>
            <h1 className="mt-1 text-xl font-semibold tracking-tight">Tier lists</h1>
            <p className="mt-1 max-w-2xl text-[13px] text-fg-muted">Rank units, maps, weapons or anything else together. Everyone in the project can see these.</p>
          </div>
          {data.canCreate ? (
            <Button variant="primary" size="sm" onClick={() => setCreating(true)}>
              <Plus /> New tier list
            </Button>
          ) : null}
        </div>

        {live.length ? (
          <ul className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{live.map(card)}</ul>
        ) : (
          <EmptyState
            className="mt-8"
            icon={<Rows3 />}
            title="No tier lists yet"
            description={data.canCreate ? "Make one for your units: add tiers, drop in pictures and drag them into place." : "Nobody has made a tier list in this project yet."}
            action={
              data.canCreate ? (
                <Button variant="primary" size="sm" onClick={() => setCreating(true)}>
                  <Plus /> New tier list
                </Button>
              ) : undefined
            }
          />
        )}

        {archived.length ? (
          <div className="mt-8">
            <button type="button" onClick={() => setShowArchived((v) => !v)} aria-expanded={showArchived} className="flex items-center gap-1 text-[13px] font-medium text-fg-muted hover:text-fg">
              <ChevronDown className={cn("size-4 transition-transform", !showArchived && "-rotate-90")} /> Archived ({archived.length})
            </button>
            {showArchived ? <ul className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{archived.map(card)}</ul> : null}
          </div>
        ) : null}
      </div>

      <CreateTierListDialog
        open={creating}
        onOpenChange={setCreating}
        projectId={projectId}
        onCreated={(list) => {
          setCreating(false);
          refresh();
          router.push(`${base}/${list.slug}`);
        }}
      />
      {duplicating ? (
        <DuplicateDialog
          open
          onOpenChange={(open) => (open ? null : setDuplicating(null))}
          list={duplicating}
          onDone={(copy) => {
            setDuplicating(null);
            refresh();
            router.push(`${base}/${copy.slug}`);
          }}
        />
      ) : null}
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => (open ? null : setDeleting(null))}
        title={`Delete ${deleting?.name ?? "tier list"}?`}
        description="Its tiers, items, notes and pictures are removed for good. Copies made from it keep their own pictures."
        confirmLabel="Delete permanently"
        destructive
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate({ listId: deleting.id })}
      />
    </div>
  );
}

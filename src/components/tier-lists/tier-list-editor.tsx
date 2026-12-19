"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  rectIntersection,
  TouchSensor,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArchiveRestore,
  CheckSquare,
  ClipboardPaste,
  Copy,
  Download,
  ImagePlus,
  Inbox,
  Lock,
  MoreHorizontal,
  Plus,
  Redo2,
  Search,
  Settings2,
  SlidersHorizontal,
  Trash2,
  Type,
  Undo2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type MouseEvent } from "react";
import { toast } from "sonner";
import { useHotkeys } from "@/hooks/use-hotkeys";
import { useMediaQuery } from "@/hooks/use-media-query";
import { qk, useRpcMutation } from "@/lib/queries";
import {
  CAPTION_LABELS,
  CAPTION_MODES,
  IMAGE_FIT_LABELS,
  IMAGE_FITS,
  ITEM_SIZE_LABELS,
  ITEM_SIZES,
  itemsIn,
  LABEL_WIDTH_LABELS,
  LABEL_WIDTHS,
  readableTextColor,
  TIER_LIST_LIMITS,
  type TierItemDTO,
  type TierListViewDTO,
} from "@/lib/tier-lists";
import { cn, isTypingTarget } from "@/lib/utils";
import { useRealtimeProject } from "../realtime";
import { TipAnchor, useTutorial } from "../tutorial/tutorial";
import { Button } from "../ui/button";
import { Select } from "../ui/controls";
import { Input } from "../ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, Popover, PopoverContent, PopoverTrigger, Tooltip } from "../ui/menu";
import { ItemDialog } from "./item-dialog";
import { AddTextDialog, DuplicateDialog, ExportDialog, ListSettingsDialog } from "./tier-list-dialogs";
import { clipMatches, clipText, readClip, useTierClip, writeClip, type TierClip } from "./tier-clipboard";
import { ItemArea, POOL_ID, TierRow } from "./tier-row";
import { TileFace } from "./tier-tile";
import { useTierList } from "./use-tier-list";

type Containers = Record<string, string[]>;
const NO_IDS: ReadonlySet<string> = new Set();

function hasDroppedFiles(e: DragEvent) {
  const types = Array.from(e.dataTransfer?.types ?? []);
  return types.includes("Files") || types.includes("text/uri-list");
}

/**
 * One tier list: tiers top to bottom with their items, and the unranked pool underneath. Editors drag
 * items between tiers (or tap one on a phone and pick its tier), drop or paste pictures anywhere, and
 * can undo every change. Everyone in the project can look, search and export it as an image.
 */
export function TierListEditor({ initial, studioSlug, projectSlug }: { initial: TierListViewDTO; studioSlug: string; projectSlug: string }) {
  const projectId = initial.project.id;
  useRealtimeProject(projectId);
  const router = useRouter();
  const queryClient = useQueryClient();
  const { view, actions, undo, redo, canUndo, canRedo, nextUndo, nextRedo } = useTierList(initial);
  const { list, tiers, items } = view;
  const { settings } = list;
  const { canEdit, canManage } = view.viewer.permissions;
  const { canCreate } = view.viewer;
  const touch = useMediaQuery("(pointer: coarse)");
  const tutorial = useTutorial();
  const base = `/${studioSlug}/${projectSlug}/t`;

  // Someone renamed the list: keep the address in step without a reload.
  useEffect(() => {
    const path = `${base}/${list.slug}`;
    if (window.location.pathname !== path && window.location.pathname.startsWith(`${base}/`)) window.history.replaceState(null, "", path);
  }, [base, list.slug]);

  const refreshPictures = useMemo(() => {
    let last = 0;
    return () => {
      if (Date.now() - last < 30_000) return;
      last = Date.now();
      void queryClient.invalidateQueries({ queryKey: qk.tierList(projectId, list.id) });
    };
  }, [queryClient, projectId, list.id]);

  // ── What's where ────────────────────────────────────────────────────────────
  const containers = useMemo<Containers>(() => {
    const map: Containers = { [POOL_ID]: itemsIn(items, null).map((i) => i.id) };
    for (const t of tiers) map[t.id] = itemsIn(items, t.id).map((i) => i.id);
    return map;
  }, [items, tiers]);
  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  /** Every item top tier to bottom, then the pool: the order selections and ranges follow. */
  const visualOrder = useMemo(() => [...tiers.map((t) => t.id), POOL_ID].flatMap((c) => containers[c] ?? []), [tiers, containers]);

  // ── Selection & search ──────────────────────────────────────────────────────
  const [selected, setSelected] = useState<ReadonlySet<string>>(NO_IDS);
  const [selectMode, setSelectMode] = useState(false);
  const anchor = useRef<string | null>(null);
  useEffect(() => {
    // Items deleted (here or by someone else) leave the selection.
    setSelected((s) => (s.size && [...s].some((id) => !itemsById.has(id)) ? new Set([...s].filter((id) => itemsById.has(id))) : s));
  }, [itemsById]);
  const clearSelection = useCallback(() => {
    setSelected(NO_IDS);
    anchor.current = null;
  }, []);
  const orderedSelection = useCallback((ids: ReadonlySet<string>) => visualOrder.filter((id) => ids.has(id)), [visualOrder]);

  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const matchCount = needle ? items.filter((i) => `${i.name} ${i.note}`.toLowerCase().includes(needle)).length : 0;
  const look = useCallback(
    (item: TierItemDTO) => ({ settings, selected: selected.has(item.id), match: needle ? `${item.name} ${item.note}`.toLowerCase().includes(needle) : null }),
    [settings, selected, needle],
  );

  // ── First-use tip, after the first real change ──────────────────────────────
  const tipped = useRef(false);
  const ranked = useCallback(() => {
    if (tipped.current) return;
    tipped.current = true;
    tutorial.trigger("tierlists.ranking");
  }, [tutorial]);

  const moveItems = useCallback(
    (ids: string[], tierId: string | null, index?: number) => {
      actions.moveItems(ids, tierId, index);
      ranked();
    },
    [actions, ranked],
  );

  // ── Pictures: file picker, drop, paste ──────────────────────────────────────
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadTarget = useRef<string | null>(null);
  const [fileOver, setFileOver] = useState<string | null>(null);
  const upload = useCallback(
    async (files: File[], tierId: string | null) => {
      await actions.uploadFiles(files, tierId);
      ranked();
    },
    [actions, ranked],
  );
  const pickPictures = (tierId: string | null) => {
    uploadTarget.current = tierId;
    fileInput.current?.click();
  };

  // ── Copy and paste (items between tier lists, and pictures) ────────────────
  const clip = useTierClip();
  /** The tier under the pointer, where Ctrl+V pastes (null: Unranked). */
  const pointerTier = useRef<string | null>(null);
  const tierName = useCallback((tierId: string | null) => {
    const tier = tierId ? tiers.find((t) => t.id === tierId) : null;
    return tier ? (tier.label ? `tier ${tier.label}` : "the tier") : "Unranked";
  }, [tiers]);

  const copyTipped = useRef(false);
  const copyItems = useCallback(
    (ids: string[], event?: ClipboardEvent) => {
      const chosen = ids.map((id) => itemsById.get(id)).filter((i): i is TierItemDTO => Boolean(i));
      if (!chosen.length) return;
      if (chosen.length > TIER_LIST_LIMITS.copyBatch) {
        toast.error(`Copy up to ${TIER_LIST_LIMITS.copyBatch} items at a time. To copy the whole list, duplicate it.`);
        return;
      }
      const text = clipText(chosen);
      writeClip({ listId: list.id, listName: list.name, itemIds: chosen.map((i) => i.id), text });
      if (event?.clipboardData) {
        event.clipboardData.setData("text/plain", text);
        event.preventDefault();
      } else {
        void navigator.clipboard?.writeText(text).catch(() => {});
      }
      toast.success(chosen.length === 1 ? "Item copied" : `${chosen.length} items copied`, {
        id: "tier-copy",
        description: touch ? "Open any tier list and tap Add, then Paste." : "Open any tier list and press Ctrl+V (or Add, then Paste).",
      });
      if (!copyTipped.current) {
        copyTipped.current = true;
        tutorial.trigger("tierlists.copy");
      }
    },
    [itemsById, list.id, list.name, touch, tutorial],
  );

  const paste = useCallback(
    async (from: TierClip, tierId: string | null) => {
      const pasted = await actions.pasteItems(from, tierId);
      if (!pasted.length) return;
      // Selected, so they can be dragged or moved on straight away.
      anchor.current = null;
      setSelected(new Set(pasted.map((i) => i.id)));
      toast.success(`Pasted ${pasted.length === 1 ? "1 item" : `${pasted.length} items`} into ${tierName(tierId)}`, { id: "tier-copy" });
      ranked();
    },
    [actions, tierName, ranked],
  );

  useEffect(() => {
    // Ctrl+C with items selected copies them (unless text on the page is selected).
    const onCopy = (event: ClipboardEvent) => {
      if (!selected.size || isTypingTarget(event.target) || document.querySelector("[role=dialog], [role=alertdialog]")) return;
      if (window.getSelection()?.toString()) return;
      copyItems(orderedSelection(selected), event);
    };
    window.addEventListener("copy", onCopy);
    return () => window.removeEventListener("copy", onCopy);
  }, [selected, copyItems, orderedSelection]);

  useEffect(() => {
    if (!canEdit) return;
    const onPaste = (event: ClipboardEvent) => {
      if (isTypingTarget(event.target) || document.querySelector("[role=dialog], [role=alertdialog]")) return;
      const target = pointerTier.current;
      const files = Array.from(event.clipboardData?.files ?? []).filter((f) => f.type.startsWith("image/"));
      if (files.length) {
        event.preventDefault();
        void upload(files, target);
        return;
      }
      // Items copied from a tier list, if that's still what's on the clipboard.
      const copied = readClip();
      if (copied && clipMatches(copied, event.clipboardData?.getData("text/plain") ?? "")) {
        event.preventDefault();
        void paste(copied, target);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [canEdit, upload, paste]);

  const dropTarget = (e: DragEvent) => (e.target as Element | null)?.closest?.("[data-tier-drop]")?.getAttribute("data-tier-drop") ?? POOL_ID;
  const fileHandlers = canEdit
    ? {
        onDragOver: (e: DragEvent<HTMLDivElement>) => {
          if (!hasDroppedFiles(e)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          setFileOver(dropTarget(e));
        },
        onDragLeave: (e: DragEvent<HTMLDivElement>) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFileOver(null);
        },
        onDrop: (e: DragEvent<HTMLDivElement>) => {
          if (!hasDroppedFiles(e)) return;
          e.preventDefault();
          const target = dropTarget(e);
          setFileOver(null);
          const files = Array.from(e.dataTransfer.files);
          if (!files.length) {
            toast.error("That picture came from a web page. Save it to your computer first, then drop the file here (or copy it and paste with Ctrl+V).");
            return;
          }
          void upload(files, target === POOL_ID ? null : target);
        },
      }
    : {};

  // ── Drag and drop ───────────────────────────────────────────────────────────
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates, keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] } }),
  );
  const [dragItems, setDragItems] = useState<Containers | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [group, setGroup] = useState<string[]>([]);
  const shown = dragItems ?? containers;
  const shownRef = useRef(shown);
  shownRef.current = shown;
  const lastOver = useRef<string | null>(null);
  const dragEndedAt = useRef(0);
  const origin = useRef<{ container: string; index: number } | null>(null);

  const findContainer = (id: string, source: Containers) => (id in source ? id : Object.keys(source).find((c) => source[c]!.includes(id)));

  const collision = useCallback<CollisionDetection>((args) => {
    const source = shownRef.current;
    if (!args.pointerCoordinates) return rectIntersection(args);
    const hits = pointerWithin(args);
    const item = hits.find((h) => !(String(h.id) in source));
    const hit = item ?? hits[0];
    if (hit) {
      lastOver.current = String(hit.id);
      return [hit];
    }
    return lastOver.current ? [{ id: lastOver.current }] : [];
  }, []);

  const onDragStart = ({ active }: DragStartEvent) => {
    const id = String(active.id);
    const moving = selected.has(id) && selected.size > 1 ? orderedSelection(selected) : [id];
    const others = new Set(moving.filter((m) => m !== id));
    const start: Containers = {};
    for (const [c, ids] of Object.entries(containers)) start[c] = ids.filter((x) => !others.has(x));
    const container = findContainer(id, start)!;
    origin.current = { container, index: start[container]!.indexOf(id) };
    lastOver.current = null;
    setGroup(moving);
    setActiveId(id);
    setDragItems(start);
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const activeKey = String(active.id);
    const overKey = String(over.id);
    setDragItems((prev) => {
      const source = prev ?? containers;
      const from = findContainer(activeKey, source);
      const to = findContainer(overKey, source);
      if (!from || !to || from === to) return prev;
      const target = source[to]!.filter((x) => x !== activeKey);
      let index = target.length;
      if (!(overKey in source)) {
        const overIndex = target.indexOf(overKey);
        const translated = active.rect.current.translated;
        const after = translated ? translated.left + translated.width / 2 > over.rect.left + over.rect.width / 2 : false;
        index = overIndex < 0 ? target.length : overIndex + (after ? 1 : 0);
      }
      target.splice(index, 0, activeKey);
      return { ...source, [from]: source[from]!.filter((x) => x !== activeKey), [to]: target };
    });
  };

  const resetDrag = () => {
    setDragItems(null);
    setActiveId(null);
    setGroup([]);
    origin.current = null;
    dragEndedAt.current = Date.now();
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const source = dragItems ?? containers;
    const activeKey = String(active.id);
    const container = findContainer(activeKey, source);
    if (!over || !container) return resetDrag();
    let ordered = source[container]!;
    const overKey = String(over.id);
    if (!(overKey in source) && overKey !== activeKey && findContainer(overKey, source) === container) {
      ordered = arrayMove(ordered, ordered.indexOf(activeKey), ordered.indexOf(overKey));
    }
    const index = ordered.indexOf(activeKey);
    const unchanged = group.length === 1 && origin.current?.container === container && origin.current.index === index;
    const moving = group;
    resetDrag();
    if (unchanged || index < 0) return;
    moveItems(moving, container === POOL_ID ? null : container, index);
    if (moving.length > 1) clearSelection();
  };

  // ── Item clicks ─────────────────────────────────────────────────────────────
  const [openItemId, setOpenItemId] = useState<string | null>(null);
  const openItem = openItemId ? (itemsById.get(openItemId) ?? null) : null;
  const onActivate = useCallback(
    (item: TierItemDTO, event: MouseEvent) => {
      if (Date.now() - dragEndedAt.current < 250) return;
      const toggle = event.ctrlKey || event.metaKey || selectMode;
      // Everyone can select (to copy); moving and deleting a selection stay with editors.
      if (event.shiftKey && anchor.current) {
        const a = visualOrder.indexOf(anchor.current);
        const b = visualOrder.indexOf(item.id);
        if (a >= 0 && b >= 0) {
          const [from, to] = a < b ? [a, b] : [b, a];
          setSelected((s) => new Set([...s, ...visualOrder.slice(from, to + 1)]));
          return;
        }
      }
      if (toggle || event.shiftKey) {
        anchor.current = item.id;
        setSelected((s) => {
          const next = new Set(s);
          if (next.has(item.id)) next.delete(item.id);
          else next.add(item.id);
          return next;
        });
        return;
      }
      setOpenItemId(item.id);
    },
    [selectMode, visualOrder],
  );

  // ── Keyboard ────────────────────────────────────────────────────────────────
  const dialogsOpen = () => Boolean(document.querySelector("[role=dialog], [role=alertdialog]"));
  useHotkeys({
    "mod+z": (e) => {
      if (!canEdit || isTypingTarget(e.target) || dialogsOpen()) return;
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    },
    "mod+y": (e) => {
      if (!canEdit || isTypingTarget(e.target) || dialogsOpen()) return;
      e.preventDefault();
      redo();
    },
    "mod+a": (e) => {
      if (isTypingTarget(e.target) || dialogsOpen()) return;
      e.preventDefault();
      setSelected(new Set(visualOrder));
    },
    escape: () => {
      if (selected.size && !dialogsOpen()) clearSelection();
    },
    delete: () => {
      if (canEdit && selected.size && !dialogsOpen()) {
        actions.deleteItems([...selected]);
        clearSelection();
      }
    },
    backspace: (e) => {
      if (canEdit && selected.size && !dialogsOpen() && !isTypingTarget(e.target)) {
        actions.deleteItems([...selected]);
        clearSelection();
      }
    },
  });

  // ── Dialogs & list actions ──────────────────────────────────────────────────
  const [addText, setAddText] = useState<{ tierId: string | null } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [editingList, setEditingList] = useState(false);
  const archive = useRpcMutation("tierList.update", {
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: qk.tierLists(projectId) });
      toast.success(saved.archived ? "Tier list archived" : "Tier list restored", saved.archived ? { action: { label: "Undo", onClick: () => archive.mutate({ listId: list.id, archived: false }) } } : undefined);
    },
  });
  const readOnlyReason = view.project.archived ? "This project is archived, so its tier lists are read-only." : list.archived ? "This tier list is archived and read-only." : !canEdit ? (list.editAccess === "CREATOR" ? "Only the person who made this tier list (and managers) can change it." : null) : null;

  const tierActions = (tierId: string, index: number) => ({
    update: (patch: Parameters<typeof actions.updateTier>[1], label?: string) => actions.updateTier(tierId, patch, label),
    move: (to: "up" | "down" | "top" | "bottom") => actions.moveTier(tierId, to),
    addAbove: () => void actions.addTier(index),
    addBelow: () => void actions.addTier(index + 1),
    clear: () => moveItems(containers[tierId] ?? [], null),
    remove: () => actions.deleteTier(tierId),
    paste: clip ? { count: clip.itemIds.length, run: () => void paste(clip, tierId) } : undefined,
  });

  const activeItem = activeId ? itemsById.get(activeId) : null;
  const selectionList = orderedSelection(selected);
  const unrankedCount = containers[POOL_ID]!.length;

  return (
    <div
      className="scrollbar-thin h-full overflow-y-auto"
      {...fileHandlers}
      onPointerOver={(e) => {
        const target = (e.target as Element).closest?.("[data-tier-drop]")?.getAttribute("data-tier-drop");
        pointerTier.current = target && target !== POOL_ID ? target : null;
      }}
    >
      <div className="mx-auto max-w-6xl px-3 pb-28 pt-5 sm:px-4 md:px-8">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[12px] text-fg-subtle">
              <Link href={`/${studioSlug}/${projectSlug}`} className="hover:text-fg">
                {view.project.icon} {view.project.name}
              </Link>{" "}
              /{" "}
              <Link href={base} className="hover:text-fg">
                Tier lists
              </Link>
            </p>
            <h1 className="mt-1 flex flex-wrap items-center gap-2 text-xl font-semibold tracking-tight [overflow-wrap:anywhere]">
              {list.name}
              {list.editAccess === "CREATOR" ? (
                <Tooltip content="Only its creator and managers can change it">
                  <span className="inline-flex items-center gap-1 rounded bg-surface-3 px-1.5 text-[11px] font-medium text-fg-muted">
                    <Lock className="size-3" /> Locked
                  </span>
                </Tooltip>
              ) : null}
              {list.archived ? <span className="rounded bg-warning/15 px-1.5 text-[11px] font-semibold text-warning">Archived</span> : null}
            </h1>
            {list.description ? <p className="mt-1 max-w-2xl whitespace-pre-wrap text-[13px] text-fg-muted">{list.description}</p> : null}
          </div>
        </div>

        {/* Toolbar: stays in view on long lists */}
        <div className="sticky top-0 z-20 -mx-3 mt-2 flex flex-wrap items-center gap-2 bg-bg/90 px-3 py-2 backdrop-blur sm:-mx-4 sm:px-4 md:-mx-8 md:px-8">
          {canEdit ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="primary" size="sm">
                  <Plus /> Add
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-64">
                {clip ? (
                  <>
                    <DropdownMenuItem onSelect={() => void paste(clip, null)}>
                      <ClipboardPaste />
                      <span className="min-w-0">
                        <span className="block">Paste {clip.itemIds.length === 1 ? "the copied item" : `${clip.itemIds.length} copied items`}</span>
                        <span className="block truncate text-[11px] text-fg-subtle">From {clip.listId === list.id ? "this list" : clip.listName}, into Unranked</span>
                      </span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                ) : null}
                <DropdownMenuItem onSelect={() => pickPictures(null)}>
                  <ImagePlus /> Pictures…
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setAddText({ tierId: null })}>
                  <Type /> Text items…
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void actions.addTier(tiers.length)}>
                  <Plus /> Tier at the bottom
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[11px] font-normal leading-snug text-fg-subtle">{touch ? "Pictures go to Unranked." : "Tip: drop picture files on a tier, or paste with Ctrl+V."}</DropdownMenuLabel>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          <div className="relative min-w-0 flex-1 basis-40 sm:max-w-64">
            <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-fg-subtle" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find an item" aria-label="Find an item" className="h-7 pl-7 pr-14 text-[13px]" />
            {needle ? <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] tabular-nums text-fg-subtle">{matchCount} found</span> : null}
          </div>
          <div className="flex items-center gap-1">
            <Popover>
              <Tooltip content="Display">
                <PopoverTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label="Display">
                    <SlidersHorizontal />
                  </Button>
                </PopoverTrigger>
              </Tooltip>
              <PopoverContent align="end" className="grid w-64 gap-3">
                <DisplaySetting label="Item size" value={settings.itemSize} disabled={!canEdit} options={ITEM_SIZES.map((v) => ({ value: v, label: ITEM_SIZE_LABELS[v] }))} onChange={(v) => actions.updateSettings({ itemSize: v })} />
                <DisplaySetting label="Captions" value={settings.captions} disabled={!canEdit} options={CAPTION_MODES.map((v) => ({ value: v, label: CAPTION_LABELS[v] }))} onChange={(v) => actions.updateSettings({ captions: v })} />
                <DisplaySetting label="Pictures" value={settings.imageFit} disabled={!canEdit} options={IMAGE_FITS.map((v) => ({ value: v, label: IMAGE_FIT_LABELS[v] }))} onChange={(v) => actions.updateSettings({ imageFit: v })} />
                <DisplaySetting label="Tier labels" value={settings.labelWidth} disabled={!canEdit} options={LABEL_WIDTHS.map((v) => ({ value: v, label: LABEL_WIDTH_LABELS[v] }))} onChange={(v) => actions.updateSettings({ labelWidth: v })} />
                <p className="text-[11px] text-fg-subtle">{canEdit ? "Saved with the list, for everyone." : "Set by the list's editors."}</p>
              </PopoverContent>
            </Popover>
            {canEdit ? (
              <TipAnchor tip="tierlists.ranking" facts={{ canEdit, touch }}>
                <span className="flex items-center gap-1">
                  <Tooltip content={selectMode ? "Stop selecting" : "Select several items"}>
                    <Button
                      variant={selectMode ? "secondary" : "ghost"}
                      size="icon-sm"
                      aria-label={selectMode ? "Stop selecting" : "Select several items"}
                      aria-pressed={selectMode}
                      onClick={() => {
                        setSelectMode((m) => !m);
                        if (selectMode) clearSelection();
                      }}
                    >
                      <CheckSquare />
                    </Button>
                  </Tooltip>
                  <Tooltip content={nextUndo ? `Undo ${nextUndo}` : "Undo"} shortcut="Ctrl+Z">
                    <Button variant="ghost" size="icon-sm" aria-label="Undo" disabled={!canUndo} onClick={undo}>
                      <Undo2 />
                    </Button>
                  </Tooltip>
                  <Tooltip content={nextRedo ? `Redo ${nextRedo}` : "Redo"} shortcut="Ctrl+Shift+Z">
                    <Button variant="ghost" size="icon-sm" aria-label="Redo" disabled={!canRedo} onClick={redo}>
                      <Redo2 />
                    </Button>
                  </Tooltip>
                </span>
              </TipAnchor>
            ) : (
              // People who can't change the list can still select items to copy them.
              <Tooltip content={selectMode ? "Stop selecting" : "Select items to copy"}>
                <Button
                  variant={selectMode ? "secondary" : "ghost"}
                  size="icon-sm"
                  aria-label={selectMode ? "Stop selecting" : "Select items to copy"}
                  aria-pressed={selectMode}
                  onClick={() => {
                    setSelectMode((m) => !m);
                    if (selectMode) clearSelection();
                  }}
                >
                  <CheckSquare />
                </Button>
              </Tooltip>
            )}
            <Tooltip content="Export as image">
              <Button variant="ghost" size="icon-sm" aria-label="Export as image" onClick={() => setExporting(true)}>
                <Download />
              </Button>
            </Tooltip>
            {canCreate || canManage ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label="More">
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  {canManage && !list.archived ? (
                    <DropdownMenuItem onSelect={() => setEditingList(true)}>
                      <Settings2 /> Name and access…
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuItem onSelect={() => setDuplicating(true)}>
                    <Copy /> Duplicate…
                  </DropdownMenuItem>
                  {canEdit ? (
                    <DropdownMenuItem disabled={unrankedCount === items.length} onSelect={() => actions.unrankAll()}>
                      <Inbox /> Unrank everything
                    </DropdownMenuItem>
                  ) : null}
                  {canManage ? (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onSelect={() => archive.mutate({ listId: list.id, archived: !list.archived })}>
                        {list.archived ? <ArchiveRestore /> : <Archive />} {list.archived ? "Restore" : "Archive"}
                      </DropdownMenuItem>
                    </>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        </div>

        {readOnlyReason ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2 text-[13px] text-fg-muted">
            <span>{readOnlyReason}</span>
            {list.archived && canManage && !view.project.archived ? (
              <Button size="xs" variant="secondary" onClick={() => archive.mutate({ listId: list.id, archived: false })}>
                <ArchiveRestore /> Restore
              </Button>
            ) : null}
          </div>
        ) : null}

        <input
          ref={fileInput}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (files.length) void upload(files, uploadTarget.current);
          }}
        />

        <DndContext id={`tier-list-${list.id}`} sensors={sensors} collisionDetection={collision} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={resetDrag}>
          {/* Tiers */}
          <div className="mt-2 overflow-hidden rounded-md border border-black bg-black shadow-sm">
            {tiers.length === 0 ? <p className="bg-[#1a1a17] px-4 py-6 text-center text-[13px] text-white/50">No tiers yet.{canEdit ? " Add one below." : ""}</p> : null}
            {tiers.map((tier, index) => (
              <TierRow
                key={tier.id}
                tier={tier}
                items={(shown[tier.id] ?? []).map((id) => itemsById.get(id)!).filter(Boolean)}
                isFirst={index === 0}
                isLast={index === tiers.length - 1}
                canEdit={canEdit}
                settings={settings}
                look={look}
                hiddenIds={NO_IDS}
                onActivate={onActivate}
                onImageError={refreshPictures}
                fileOver={fileOver === tier.id}
                actions={tierActions(tier.id, index)}
              />
            ))}
          </div>
          {canEdit ? (
            <Button variant="ghost" size="sm" className="mt-1.5" onClick={() => void actions.addTier(tiers.length)}>
              <Plus /> Add tier
            </Button>
          ) : null}

          {/* Unranked */}
          <section data-tier-drop={POOL_ID} className={cn("mt-5 rounded-md border border-border bg-surface-2/60", fileOver === POOL_ID && "outline outline-2 -outline-offset-2 outline-accent")} aria-label="Unranked items">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
              <h2 className="text-[13px] font-semibold">
                Unranked <span className="font-normal tabular-nums text-fg-subtle">{unrankedCount}</span>
              </h2>
              {canEdit ? (
                <div className="flex gap-1">
                  <Button size="xs" variant="secondary" onClick={() => pickPictures(null)}>
                    <ImagePlus /> Pictures
                  </Button>
                  <Button size="xs" variant="secondary" onClick={() => setAddText({ tierId: null })}>
                    <Type /> Text
                  </Button>
                </div>
              ) : null}
            </div>
            <ItemArea
              containerId={POOL_ID}
              items={(shown[POOL_ID] ?? []).map((id) => itemsById.get(id)!).filter(Boolean)}
              look={look}
              canEdit={canEdit}
              hiddenIds={NO_IDS}
              onActivate={onActivate}
              onImageError={refreshPictures}
              settings={settings}
              className="min-h-24 p-2"
              empty={
                canEdit
                  ? touch
                    ? "Add pictures or text, then tap an item to pick its tier (or press and hold to drag it)."
                    : "Drop picture files here or on a tier, paste with Ctrl+V, or use Add. Then drag items into tiers."
                  : items.length
                    ? "Everything is ranked."
                    : "Nothing here yet."
              }
            />
          </section>

          <DragOverlay dropAnimation={{ duration: 160, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" }}>
            {activeItem ? (
              <span className="relative block cursor-grabbing rounded-[5px] shadow-xl ring-2 ring-accent">
                <TileFace item={activeItem} settings={settings} />
                {group.length > 1 ? <span className="absolute -right-2 -top-2 rounded-full bg-accent px-1.5 text-[11px] font-semibold leading-5 text-accent-fg">{group.length}</span> : null}
              </span>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>

      {/* Selection bar */}
      {selected.size ? (
        <div className="fixed inset-x-0 bottom-3 z-40 flex justify-center px-3">
          <div className="flex max-w-full flex-wrap items-center gap-1.5 rounded-xl border border-border-strong bg-surface-2 p-1.5 pl-3 shadow-lg">
            <span className="text-[13px] font-medium tabular-nums">{selected.size} selected</span>
            {canEdit ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="primary">
                    Move to…
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="center" className="w-52">
                  {tiers.map((t) => (
                    <DropdownMenuItem
                      key={t.id}
                      onSelect={() => {
                        moveItems(selectionList, t.id);
                        clearSelection();
                      }}
                    >
                      <span className="flex h-5 min-w-6 items-center justify-center rounded-[3px] px-1 text-[11px] font-bold" style={{ background: t.color, color: readableTextColor(t.color) }}>
                        {t.label || " "}
                      </span>
                      <span className="truncate">{t.note || (t.label ? `Tier ${t.label}` : "Unnamed tier")}</span>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => {
                      moveItems(selectionList, null);
                      clearSelection();
                    }}
                  >
                    <Inbox /> Unranked
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
            <TipAnchor tip="tierlists.copy" facts={{ canPaste: canEdit || canCreate, touch }}>
              <span className="inline-flex">
                <Tooltip content="Copy, to paste into any tier list" shortcut="Ctrl+C">
                  <Button size="sm" variant={canEdit ? "secondary" : "primary"} onClick={() => copyItems(selectionList)}>
                    <Copy /> Copy
                  </Button>
                </Tooltip>
              </span>
            </TipAnchor>
            {canEdit ? (
              <Button
                size="sm"
                variant="danger-ghost"
                onClick={() => {
                  actions.deleteItems(selectionList);
                  clearSelection();
                }}
              >
                <Trash2 /> Delete
              </Button>
            ) : null}
            <Tooltip content="Clear selection" shortcut="Esc">
              <Button size="icon-sm" variant="ghost" aria-label="Clear selection" onClick={clearSelection}>
                <X />
              </Button>
            </Tooltip>
          </div>
        </div>
      ) : null}

      <ItemDialog
        item={openItem}
        tiers={tiers}
        settings={settings}
        canEdit={canEdit}
        onClose={() => setOpenItemId(null)}
        onUpdate={actions.updateItem}
        onMove={(itemId, tierId) => moveItems([itemId], tierId)}
        onDelete={(itemId) => actions.deleteItems([itemId])}
        onReplacePicture={actions.replacePicture}
        onRemovePicture={actions.removePicture}
        onCopy={(itemId) => copyItems([itemId])}
      />
      <AddTextDialog
        open={Boolean(addText)}
        onOpenChange={(open) => (open ? null : setAddText(null))}
        tiers={tiers}
        defaultTierId={addText?.tierId ?? null}
        onAdd={async (names, tierId, color) => {
          await actions.addText(names, tierId, color);
          ranked();
        }}
      />
      <ExportDialog open={exporting} onOpenChange={setExporting} view={view} />
      {canCreate ? (
        <DuplicateDialog
          open={duplicating}
          onOpenChange={setDuplicating}
          list={list}
          onDone={(copy) => {
            setDuplicating(false);
            void queryClient.invalidateQueries({ queryKey: qk.tierLists(projectId) });
            router.push(`${base}/${copy.slug}`);
          }}
        />
      ) : null}
      {canManage ? (
        <ListSettingsDialog
          open={editingList}
          onOpenChange={setEditingList}
          list={list}
          onSaved={() => void queryClient.invalidateQueries({ queryKey: qk.tierLists(projectId) })}
        />
      ) : null}
    </div>
  );
}

function DisplaySetting<V extends string>({ label, value, options, onChange, disabled }: { label: string; value: V; options: Array<{ value: V; label: string }>; onChange: (value: V) => void; disabled: boolean }) {
  return (
    <label className="grid gap-1 text-[12px] font-medium text-fg-muted">
      {label}
      <Select value={value} onValueChange={onChange} options={options} disabled={disabled} aria-label={label} />
    </label>
  );
}

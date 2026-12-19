"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { POSITION_GAP, positionBetween } from "@/lib/positions";
import { qk } from "@/lib/queries";
import { errorMessage, getClientId, rpc } from "@/lib/rpc-client";
import {
  applyPlacements,
  itemsIn,
  nameFromFile,
  planPlacement,
  tierColorAt,
  type Placement,
  type TierDTO,
  type TierItemDTO,
  type TierListSettings,
  type TierListViewDTO,
} from "@/lib/tier-lists";

export type TierPatch = Partial<Pick<TierDTO, "label" | "note" | "color" | "position">>;
export type ItemPatch = { name?: string; note?: string; color?: string | null };

/** One undoable change, with what's needed to replay it either way. */
type Op =
  | { kind: "place"; label: string; before: Placement[]; after: Placement[] }
  | { kind: "tier"; label: string; tierId: string; before: TierPatch; after: TierPatch }
  | { kind: "addTier"; label: string; tier: TierDTO }
  | { kind: "deleteTier"; label: string; tier: TierDTO; moved: Placement[] }
  | { kind: "addItems"; label: string; items: TierItemDTO[] }
  | { kind: "deleteItems"; label: string; items: TierItemDTO[] }
  | { kind: "item"; label: string; itemId: string; before: ItemPatch; after: ItemPatch }
  | { kind: "settings"; label: string; before: Partial<TierListSettings>; after: Partial<TierListSettings> };

const HISTORY_LIMIT = 200;
const UPLOAD_CONCURRENCY = 3;

const sortTiers = (tiers: TierDTO[]) => [...tiers].sort((a, b) => a.position - b.position || (a.id < b.id ? -1 : 1));

function pick<T extends object>(source: T, keys: Array<keyof T>): Partial<T> {
  const out: Partial<T> = {};
  for (const k of keys) out[k] = source[k];
  return out;
}

async function uploadPicture(listId: string, file: File, options: { tierId?: string | null; itemId?: string; name?: string }): Promise<TierItemDTO> {
  const form = new FormData();
  form.set("file", file);
  if (options.tierId) form.set("tierId", options.tierId);
  if (options.itemId) form.set("itemId", options.itemId);
  if (options.name) form.set("name", options.name);
  let res: Response;
  try {
    res = await fetch(`/api/tier-lists/${listId}/images`, { method: "POST", body: form, headers: { "x-client-id": getClientId() }, credentials: "same-origin" });
  } catch {
    throw new Error("Network connection lost. Try the upload again.");
  }
  const payload = (await res.json().catch(() => null)) as { data?: TierItemDTO; error?: { message: string } } | null;
  if (!res.ok || !payload?.data) throw new Error(payload?.error?.message ?? "The picture couldn't be uploaded.");
  return payload.data;
}

/**
 * A tier list's data and every change to it. Changes show immediately (optimistic), are saved in the
 * background, and are recorded for Undo/Redo; a failed save shows why and reloads the list.
 */
export function useTierList(initial: TierListViewDTO) {
  const queryClient = useQueryClient();
  const projectId = initial.project.id;
  const listId = initial.list.id;
  const key = useMemo(() => qk.tierList(projectId, listId), [projectId, listId]);
  const fetchedAt = useRef(0);
  const { data: view } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const data = await rpc("tierList.get", { listId });
      fetchedAt.current = Date.now();
      return data;
    },
    initialData: initial,
    staleTime: 10_000,
  });
  const viewRef = useRef(view);
  viewRef.current = view;

  const setView = useCallback(
    (fn: (v: TierListViewDTO) => TierListViewDTO) => {
      queryClient.setQueryData<TierListViewDTO>(key, (v) => {
        const next = v ? fn(v) : v;
        if (next) viewRef.current = next;
        return next;
      });
    },
    [queryClient, key],
  );

  /**
   * Saves in the background, one write at a time in the order they were made (so an Undo can never
   * reach the server before the change it undoes); reloads when a save fails, or when someone else's
   * change arrived meanwhile.
   */
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve());
  const save = useCallback(
    <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
      // From when the change was made: a reload that lands while it waits its turn shows the old state.
      const started = Date.now();
      const run = saveQueue.current.then(async () => {
        try {
          const result = await fn();
          if (fetchedAt.current > started) void queryClient.invalidateQueries({ queryKey: key });
          return result;
        } catch (error) {
          toast.error(errorMessage(error));
          void queryClient.invalidateQueries({ queryKey: key });
          return undefined;
        }
      });
      saveQueue.current = run;
      return run;
    },
    [queryClient, key],
  );

  // ── Local (optimistic) edits ───────────────────────────────────────────────
  const local = useMemo(
    () => ({
      place: (placements: Placement[]) => setView((v) => ({ ...v, items: applyPlacements(v.items, placements) })),
      patchTier: (tierId: string, patch: TierPatch) => setView((v) => ({ ...v, tiers: sortTiers(v.tiers.map((t) => (t.id === tierId ? { ...t, ...patch } : t))) })),
      addTier: (tier: TierDTO, placements: Placement[] = []) =>
        setView((v) => ({ ...v, tiers: sortTiers([...v.tiers.filter((t) => t.id !== tier.id), tier]), items: applyPlacements(v.items, placements) })),
      removeTier: (tierId: string) =>
        setView((v) => {
          const moving = itemsIn(v.items, tierId).map((i) => i.id);
          const placements = planPlacement(v.items, moving, null, itemsIn(v.items, null).length);
          return { ...v, tiers: v.tiers.filter((t) => t.id !== tierId), items: applyPlacements(v.items, placements) };
        }),
      addItems: (items: TierItemDTO[]) => setView((v) => ({ ...v, items: [...v.items.filter((i) => !items.some((n) => n.id === i.id)), ...items] })),
      removeItems: (ids: string[]) => {
        const gone = new Set(ids);
        setView((v) => ({ ...v, items: v.items.filter((i) => !gone.has(i.id)) }));
      },
      patchItem: (itemId: string, patch: Partial<TierItemDTO>) => setView((v) => ({ ...v, items: v.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) })),
      settings: (patch: Partial<TierListSettings>) => setView((v) => ({ ...v, list: { ...v.list, settings: { ...v.list.settings, ...patch } } })),
    }),
    [setView],
  );

  // ── History ─────────────────────────────────────────────────────────────────
  const undoStack = useRef<Op[]>([]);
  const redoStack = useRef<Op[]>([]);
  const [historyVersion, setHistoryVersion] = useState(0);
  const record = useCallback((op: Op) => {
    undoStack.current.push(op);
    if (undoStack.current.length > HISTORY_LIMIT) undoStack.current.shift();
    redoStack.current = [];
    setHistoryVersion((n) => n + 1);
  }, []);

  /** Replays an op forwards ("redo") or backwards ("undo"): local first, then the server. */
  const perform = useCallback(
    async (op: Op, dir: "undo" | "redo") => {
      const forward = dir === "redo";
      switch (op.kind) {
        case "place": {
          const placements = forward ? op.after : op.before;
          local.place(placements);
          return save(() => rpc("tierList.place", { listId, placements }));
        }
        case "tier": {
          const patch = forward ? op.after : op.before;
          local.patchTier(op.tierId, patch);
          return save(() => rpc("tierList.updateTier", { listId, tierId: op.tierId, ...patch }));
        }
        case "addTier":
          if (forward) {
            local.addTier(op.tier);
            return save(() => rpc("tierList.restoreTier", { listId, tierId: op.tier.id, placements: [] }));
          }
          local.removeTier(op.tier.id);
          return save(() => rpc("tierList.deleteTier", { listId, tierId: op.tier.id }));
        case "deleteTier":
          if (forward) {
            local.removeTier(op.tier.id);
            return save(() => rpc("tierList.deleteTier", { listId, tierId: op.tier.id }));
          }
          local.addTier(op.tier, op.moved);
          return save(() => rpc("tierList.restoreTier", { listId, tierId: op.tier.id, placements: op.moved }));
        case "addItems":
        case "deleteItems": {
          const restore = (op.kind === "addItems") === forward;
          const ids = op.items.map((i) => i.id);
          if (restore) {
            local.addItems(op.items);
            const restored = await save(() => rpc("tierList.restoreItems", { listId, itemIds: ids }));
            if (!restored) return;
            // Items deleted over an hour ago are gone for good, and ones whose tier was deleted come back
            // unranked: show what the server really has.
            const back = new Map(restored.map((i) => [i.id, i]));
            if (op.items.some((i) => back.get(i.id)?.tierId !== i.tierId)) void queryClient.invalidateQueries({ queryKey: key });
            const lost = op.items.length - restored.length;
            if (lost > 0) toast.error(lost === op.items.length ? "Those items were deleted over an hour ago and can't be brought back." : `${lost} of the items were deleted over an hour ago and can't be brought back.`);
            return restored;
          }
          local.removeItems(ids);
          return save(() => rpc("tierList.deleteItems", { listId, itemIds: ids }));
        }
        case "item": {
          const patch = forward ? op.after : op.before;
          local.patchItem(op.itemId, patch);
          return save(() => rpc("tierList.updateItem", { listId, itemId: op.itemId, ...patch }));
        }
        case "settings": {
          const patch = forward ? op.after : op.before;
          local.settings(patch);
          return save(() => rpc("tierList.update", { listId, settings: patch }));
        }
      }
    },
    [listId, local, save, queryClient, key],
  );

  // The screen changes at once; `save` keeps the server writes in order behind earlier ones.
  const undo = useCallback(() => {
    const op = undoStack.current.pop();
    if (!op) return;
    redoStack.current.push(op);
    setHistoryVersion((n) => n + 1);
    void perform(op, "undo");
    toast(`Undid: ${op.label}`, { id: "tier-history", duration: 1600 });
  }, [perform]);

  const redo = useCallback(() => {
    const op = redoStack.current.pop();
    if (!op) return;
    undoStack.current.push(op);
    setHistoryVersion((n) => n + 1);
    void perform(op, "redo");
    toast(`Redid: ${op.label}`, { id: "tier-history", duration: 1600 });
  }, [perform]);

  // ── Actions ─────────────────────────────────────────────────────────────────
  const actions = useMemo(() => {
    const current = () => viewRef.current;
    const tierName = (tierId: string | null) => {
      if (!tierId) return "Unranked";
      const tier = current().tiers.find((t) => t.id === tierId);
      return tier?.label ? `tier ${tier.label}` : "the tier";
    };

    const place = (after: Placement[], label: string) => {
      if (!after.length) return;
      const byId = new Map(current().items.map((i) => [i.id, i]));
      const before = after.flatMap((p) => {
        const i = byId.get(p.itemId);
        return i ? [{ itemId: i.id, tierId: i.tierId, position: i.position }] : [];
      });
      local.place(after);
      record({ kind: "place", label, before, after });
      void save(() => rpc("tierList.place", { listId, placements: after }));
    };

    /** Moves items (in the given order) into a tier at `index` among its other items (end when omitted). */
    const moveItems = (ids: string[], tierId: string | null, index?: number) => {
      const items = current().items;
      const target = itemsIn(items, tierId).filter((i) => !ids.includes(i.id));
      const plan = planPlacement(items, ids, tierId, index ?? target.length);
      const count = ids.length;
      place(plan, count === 1 ? `move to ${tierName(tierId)}` : `move ${count} items to ${tierName(tierId)}`);
    };

    const updateTier = (tierId: string, patch: TierPatch, label = "tier change") => {
      const tier = current().tiers.find((t) => t.id === tierId);
      if (!tier) return;
      const keys = Object.keys(patch) as Array<keyof TierPatch>;
      if (keys.every((k) => tier[k] === patch[k])) return;
      record({ kind: "tier", label, tierId, before: pick(tier, keys), after: patch });
      local.patchTier(tierId, patch);
      void save(() => rpc("tierList.updateTier", { listId, tierId, ...patch }));
    };

    const moveTier = (tierId: string, to: "up" | "down" | "top" | "bottom") => {
      const tiers = current().tiers;
      const at = tiers.findIndex((t) => t.id === tierId);
      if (at < 0) return;
      const others = tiers.filter((t) => t.id !== tierId);
      const index = to === "top" ? 0 : to === "bottom" ? others.length : Math.max(0, Math.min(others.length, at + (to === "up" ? -1 : 1)));
      if (index === at) return;
      const position = positionBetween(others[index - 1]?.position, others[index]?.position) ?? ((others[index - 1]?.position ?? 0) + (others[index]?.position ?? POSITION_GAP)) / 2;
      updateTier(tierId, { position }, "move tier");
    };

    const addTier = async (index: number, label = "") => {
      const tiers = current().tiers;
      const position = positionBetween(tiers[index - 1]?.position, tiers[index]?.position) ?? ((tiers[index - 1]?.position ?? 0) + (tiers[index]?.position ?? 0)) / 2;
      const tier = await save(() => rpc("tierList.addTier", { listId, label, color: tierColorAt(index), position }));
      if (!tier) return null;
      local.addTier(tier);
      record({ kind: "addTier", label: "add tier", tier });
      return tier;
    };

    const deleteTier = (tierId: string) => {
      const tier = current().tiers.find((t) => t.id === tierId);
      if (!tier) return;
      const moved = itemsIn(current().items, tierId).map((i) => ({ itemId: i.id, tierId, position: i.position }));
      local.removeTier(tierId);
      record({ kind: "deleteTier", label: `delete ${tierName(tierId)}`, tier, moved });
      void save(() => rpc("tierList.deleteTier", { listId, tierId }));
    };

    const addText = async (names: string[], tierId: string | null, color: string | null) => {
      const items = await save(() => rpc("tierList.addText", { listId, tierId, items: names.map((name) => ({ name, color })) }));
      if (!items?.length) return [];
      local.addItems(items);
      record({ kind: "addItems", label: items.length === 1 ? "add item" : `add ${items.length} items`, items });
      return items;
    };

    /** Pastes copies of items copied from any tier list (this one too) at the end of a tier or the pool. */
    const pasteItems = async (from: { listId: string; itemIds: string[] }, tierId: string | null) => {
      const items = await save(() => rpc("tierList.copyItems", { listId, fromListId: from.listId, itemIds: from.itemIds, tierId }));
      if (!items?.length) return [];
      local.addItems(items);
      record({ kind: "addItems", label: items.length === 1 ? "paste item" : `paste ${items.length} items`, items });
      return items;
    };

    /** Uploads pictures (a few at a time) as new items; one Undo removes the whole batch. */
    const uploadFiles = async (files: File[], tierId: string | null) => {
      const pictures = files.filter((f) => f.type.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(f.name));
      if (!pictures.length) {
        toast.error("Drop PNG, JPG, WebP or GIF pictures.");
        return;
      }
      const toastId = `tier-upload-${Date.now()}`;
      const added: TierItemDTO[] = [];
      const failed: string[] = [];
      let done = 0;
      const progress = () => toast.loading(`Adding pictures… ${done} of ${pictures.length}`, { id: toastId });
      progress();
      const queue = [...pictures];
      const worker = async () => {
        for (let file = queue.shift(); file; file = queue.shift()) {
          try {
            const item = await uploadPicture(listId, file, { tierId, name: nameFromFile(file.name) });
            added.push(item);
            local.addItems([item]);
          } catch (error) {
            failed.push(`${file.name}: ${errorMessage(error)}`);
          }
          done += 1;
          progress();
        }
      };
      await Promise.all(Array.from({ length: Math.min(UPLOAD_CONCURRENCY, pictures.length) }, worker));
      if (added.length) record({ kind: "addItems", label: added.length === 1 ? "add picture" : `add ${added.length} pictures`, items: added });
      if (failed.length) {
        toast.error(failed.length === 1 ? failed[0] : `${failed.length} pictures couldn't be added. ${failed[0]}`, { id: toastId });
      } else {
        toast.success(added.length === 1 ? "Picture added" : `${added.length} pictures added`, { id: toastId });
      }
      // Positions were given out by the server one at a time: make sure the order matches it.
      void queryClient.invalidateQueries({ queryKey: key });
    };

    const replacePicture = async (itemId: string, file: File) => {
      try {
        const item = await uploadPicture(listId, file, { itemId });
        local.patchItem(itemId, { image: item.image });
      } catch (error) {
        toast.error(errorMessage(error));
      }
    };

    const removePicture = async (itemId: string) => {
      const item = await save(() => rpc("tierList.updateItem", { listId, itemId, removeImage: true }));
      if (item) local.patchItem(itemId, { image: null });
    };

    const updateItem = (itemId: string, patch: ItemPatch) => {
      const item = current().items.find((i) => i.id === itemId);
      if (!item) return;
      const keys = (Object.keys(patch) as Array<keyof ItemPatch>).filter((k) => item[k] !== patch[k]);
      if (!keys.length) return;
      const after = pick(patch, keys);
      record({ kind: "item", label: "item change", itemId, before: pick(item, keys) as ItemPatch, after });
      local.patchItem(itemId, after);
      void save(() => rpc("tierList.updateItem", { listId, itemId, ...after }));
    };

    const deleteItems = (ids: string[]) => {
      const gone = new Set(ids);
      const items = current().items.filter((i) => gone.has(i.id));
      if (!items.length) return;
      local.removeItems(ids);
      record({ kind: "deleteItems", label: items.length === 1 ? "delete item" : `delete ${items.length} items`, items });
      void save(() => rpc("tierList.deleteItems", { listId, itemIds: ids }));
    };

    const updateSettings = (patch: Partial<TierListSettings>) => {
      const settings = current().list.settings;
      const keys = (Object.keys(patch) as Array<keyof TierListSettings>).filter((k) => settings[k] !== patch[k]);
      if (!keys.length) return;
      record({ kind: "settings", label: "display change", before: pick(settings, keys), after: pick(patch as TierListSettings, keys) });
      local.settings(patch);
      void save(() => rpc("tierList.update", { listId, settings: patch }));
    };

    /** Everything back to unranked, keeping the order top tier to bottom. */
    const unrankAll = () => {
      const { tiers, items } = current();
      const ranked = tiers.flatMap((t) => itemsIn(items, t.id).map((i) => i.id));
      if (!ranked.length) return;
      place(planPlacement(items, ranked, null, itemsIn(items, null).length), "unrank everything");
    };

    return { moveItems, place, updateTier, moveTier, addTier, deleteTier, addText, pasteItems, uploadFiles, replacePicture, removePicture, updateItem, deleteItems, updateSettings, unrankAll };
  }, [listId, local, record, save, queryClient, key]);

  return {
    view,
    actions,
    undo,
    redo,
    canUndo: historyVersion >= 0 && undoStack.current.length > 0,
    canRedo: historyVersion >= 0 && redoStack.current.length > 0,
    nextUndo: undoStack.current.at(-1)?.label ?? null,
    nextRedo: redoStack.current.at(-1)?.label ?? null,
  };
}

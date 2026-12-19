"use client";

import { Copy, ImagePlus, ImageOff, Inbox, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ITEM_COLORS, readableTextColor, TIER_LIST_LIMITS, type TierDTO, type TierItemDTO, type TierListSettings } from "@/lib/tier-lists";
import { cn } from "@/lib/utils";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogFooter } from "../ui/dialog";
import { Input, Label, Textarea } from "../ui/input";
import { TileFace } from "./tier-tile";
import type { ItemPatch } from "./use-tier-list";

/**
 * One item: what it says, why it's placed where it is, its look, and where it goes. On phones this is
 * how items move (tap a tier); on desktop it's the place for notes and pictures.
 */
export function ItemDialog({
  item,
  tiers,
  settings,
  canEdit,
  onClose,
  onUpdate,
  onMove,
  onDelete,
  onReplacePicture,
  onRemovePicture,
  onCopy,
}: {
  item: TierItemDTO | null;
  tiers: TierDTO[];
  settings: TierListSettings;
  canEdit: boolean;
  onClose: () => void;
  onUpdate: (itemId: string, patch: ItemPatch) => void;
  onMove: (itemId: string, tierId: string | null) => void;
  onDelete: (itemId: string) => void;
  onReplacePicture: (itemId: string, file: File) => Promise<void>;
  onRemovePicture: (itemId: string) => Promise<void>;
  /** Copies the item to paste into any tier list (viewers too). */
  onCopy: (itemId: string) => void;
}) {
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const itemId = item?.id ?? null;
  useEffect(() => {
    if (!item) return;
    setName(item.name);
    setNote(item.note);
    // Only when another item opens: keep what's being typed if the list refreshes meanwhile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemId]);

  const commit = () => {
    if (!item || !canEdit) return;
    const patch: ItemPatch = {};
    const trimmedName = name.trim();
    if (trimmedName !== item.name && (trimmedName || item.image)) patch.name = trimmedName;
    if (note.trim() !== item.note) patch.note = note.trim();
    if (Object.keys(patch).length) onUpdate(item.id, patch);
  };
  const close = () => {
    commit();
    onClose();
  };

  const tierOf = item?.tierId ?? null;
  return (
    <Dialog open={Boolean(item)} onOpenChange={(open) => (open ? null : close())}>
      {item ? (
        <DialogContent title={canEdit ? "Item" : item.name || "Item"} size="md">
          <div className="grid gap-4">
            <div className="flex items-start gap-3">
              <TileFace item={{ ...item, name: name.trim() || item.name }} settings={{ ...settings, itemSize: "L", captions: "hidden" }} className="shrink-0" />
              <div className="grid min-w-0 flex-1 gap-1">
                {canEdit ? (
                  <>
                    <Label htmlFor="tier-item-name">{item.image ? "Caption" : "Text"}</Label>
                    <Input id="tier-item-name" value={name} maxLength={TIER_LIST_LIMITS.itemName} onChange={(e) => setName(e.target.value)} onBlur={commit} placeholder={item.image ? "Optional: shown under the picture" : "What the item says"} />
                    {!item.image && !name.trim() ? <p className="text-[12px] text-danger">A text item needs some text.</p> : null}
                  </>
                ) : (
                  <p className="text-[14px] font-medium [overflow-wrap:anywhere]">{item.name || "Picture"}</p>
                )}
                {canEdit ? (
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (!file) return;
                        setBusy(true);
                        await onReplacePicture(item.id, file);
                        setBusy(false);
                      }}
                    />
                    <Button size="xs" variant="secondary" loading={busy} onClick={() => fileRef.current?.click()}>
                      <ImagePlus /> {item.image ? "Replace picture" : "Add picture"}
                    </Button>
                    {item.image ? (
                      <Button
                        size="xs"
                        variant="ghost"
                        disabled={!name.trim()}
                        title={name.trim() ? undefined : "Give it some text first"}
                        onClick={async () => {
                          commit();
                          setBusy(true);
                          await onRemovePicture(item.id);
                          setBusy(false);
                        }}
                      >
                        <ImageOff /> Text only
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>

            <div className="grid gap-1">
              <Label htmlFor="tier-item-note">Note</Label>
              {canEdit ? (
                <Textarea
                  id="tier-item-note"
                  rows={3}
                  maxLength={TIER_LIST_LIMITS.itemNote}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  onBlur={commit}
                  placeholder="Why it's in this tier: strengths, counters, what it needs…"
                />
              ) : (
                <p className="whitespace-pre-wrap text-[13px] text-fg-muted [overflow-wrap:anywhere]">{item.note || "No note."}</p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label>{canEdit ? "Move to" : "Tier"}</Label>
              <div className="flex flex-wrap gap-1.5">
                {tiers.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    disabled={!canEdit}
                    aria-pressed={tierOf === t.id}
                    onClick={() => onMove(item.id, t.id)}
                    className={cn(
                      "flex h-8 min-w-10 max-w-40 items-center justify-center truncate rounded-md border-2 px-2 text-[13px] font-semibold disabled:cursor-default",
                      tierOf === t.id ? "border-white" : "border-transparent",
                      !canEdit && tierOf !== t.id && "opacity-40",
                    )}
                    style={{ background: t.color, color: readableTextColor(t.color) }}
                  >
                    {t.label || "—"}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={!canEdit}
                  aria-pressed={tierOf === null}
                  onClick={() => onMove(item.id, null)}
                  className={cn("flex h-8 items-center gap-1 rounded-md border-2 bg-surface-3 px-2 text-[13px] font-medium", tierOf === null ? "border-white" : "border-transparent", !canEdit && tierOf !== null && "opacity-40")}
                >
                  <Inbox className="size-3.5" /> Unranked
                </button>
              </div>
            </div>

            {canEdit ? (
              <div className="grid gap-1.5">
                <Label>{item.image ? "Background (behind transparent pictures)" : "Background"}</Label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdate(item.id, { color: null })}
                    aria-pressed={!item.color}
                    className={cn("h-7 rounded border border-border px-2 text-[12px] text-fg-muted", !item.color && "ring-2 ring-accent")}
                  >
                    Default
                  </button>
                  {ITEM_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => onUpdate(item.id, { color: c })}
                      aria-label={`Background ${c}`}
                      aria-pressed={item.color === c}
                      className={cn("size-7 rounded border border-black/40", item.color === c && "ring-2 ring-accent ring-offset-1 ring-offset-surface-2")}
                      style={{ background: c }}
                    />
                  ))}
                </div>
              </div>
            ) : null}

            <DialogFooter className="justify-between">
              {canEdit ? (
                <Button
                  variant="danger-ghost"
                  size="sm"
                  onClick={() => {
                    onDelete(item.id);
                    onClose();
                  }}
                >
                  <Trash2 /> Delete
                </Button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    commit();
                    onCopy(item.id);
                    onClose();
                  }}
                >
                  <Copy /> Copy
                </Button>
                <Button variant="primary" size="sm" onClick={close}>
                  Done
                </Button>
              </div>
            </DialogFooter>
          </div>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}

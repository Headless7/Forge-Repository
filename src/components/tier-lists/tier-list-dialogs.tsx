"use client";

import { Copy, Download } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/rpc-client";
import { useRpcMutation } from "@/lib/queries";
import {
  ITEM_COLORS,
  presetTiers,
  readableTextColor,
  TIER_LIST_LIMITS,
  TIER_PRESET_IDS,
  TIER_PRESETS,
  type TierDTO,
  type TierEditAccess,
  type TierListDTO,
  type TierListViewDTO,
  type TierPreset,
} from "@/lib/tier-lists";
import { cn } from "@/lib/utils";
import { Button } from "../ui/button";
import { Checkbox, Select } from "../ui/controls";
import { Dialog, DialogContent, DialogFooter } from "../ui/dialog";
import { Input, Label, Textarea } from "../ui/input";
import { renderTierListImage } from "./export-image";

/** A preset's tiers as small coloured chips. */
function PresetStrip({ preset }: { preset: TierPreset }) {
  return (
    <span className="flex gap-0.5">
      {presetTiers(preset).map((t, i) => (
        <span key={i} className="flex h-5 min-w-5 items-center justify-center rounded-[3px] px-1 text-[10px] font-bold" style={{ background: t.color, color: readableTextColor(t.color) }}>
          {t.label || " "}
        </span>
      ))}
    </span>
  );
}

export function CreateTierListDialog({ open, onOpenChange, projectId, onCreated }: { open: boolean; onOpenChange: (open: boolean) => void; projectId: string; onCreated: (list: TierListDTO) => void }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [preset, setPreset] = useState<TierPreset>("classic");
  useEffect(() => {
    if (open) {
      setName("");
      setDescription("");
      setPreset("classic");
    }
  }, [open]);
  const create = useRpcMutation("tierList.create", { onSuccess: (list) => onCreated(list) });
  const submit = () => {
    if (!name.trim()) return;
    create.mutate({ projectId, name: name.trim(), description: description.trim(), preset });
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="New tier list" description="Rank units, maps, weapons or anything else. You can add, rename and recolour tiers at any time.">
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="grid gap-1">
            <Label htmlFor="tier-list-name">Name</Label>
            <Input id="tier-list-name" autoFocus value={name} maxLength={TIER_LIST_LIMITS.name} onChange={(e) => setName(e.target.value)} placeholder="Unit tier list — Update 7" />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="tier-list-description">Description</Label>
            <Textarea id="tier-list-description" rows={2} value={description} maxLength={TIER_LIST_LIMITS.description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional: what's ranked and how (e.g. PvP, endgame, solo)" />
          </div>
          <fieldset className="grid gap-1.5">
            <legend className="mb-1.5 text-[13px] font-medium text-fg">Start with</legend>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {TIER_PRESET_IDS.map((id) => (
                <label
                  key={id}
                  className={cn(
                    "flex min-w-0 cursor-pointer flex-col gap-1.5 rounded-lg border p-2.5 transition-colors",
                    preset === id ? "border-accent bg-accent/10" : "border-border hover:border-border-strong",
                  )}
                >
                  <span className="flex items-center gap-2">
                    <input type="radio" name="tier-preset" value={id} checked={preset === id} onChange={() => setPreset(id)} className="accent-[var(--accent)]" />
                    <span className="text-[13px] font-medium">{TIER_PRESETS[id].label}</span>
                  </span>
                  <PresetStrip preset={id} />
                </label>
              ))}
            </div>
          </fieldset>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!name.trim()} loading={create.isPending}>
              Create tier list
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Text items, one per line, into a tier or the pool. */
export function AddTextDialog({
  open,
  onOpenChange,
  tiers,
  defaultTierId,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tiers: TierDTO[];
  defaultTierId: string | null;
  onAdd: (names: string[], tierId: string | null, color: string | null) => Promise<unknown>;
}) {
  const [text, setText] = useState("");
  const [tierId, setTierId] = useState<string>("pool");
  const [color, setColor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setText("");
      setTierId(defaultTierId ?? "pool");
    }
  }, [open, defaultTierId]);
  const names = text
    .split("\n")
    .map((l) => l.trim().slice(0, TIER_LIST_LIMITS.itemName))
    .filter(Boolean);
  const tooMany = names.length > TIER_LIST_LIMITS.textBatch;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Add text items" description="One item per line. Useful for names without a picture yet; you can add a picture to any item later.">
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!names.length || tooMany) return;
            setBusy(true);
            await onAdd(names, tierId === "pool" ? null : tierId, color);
            setBusy(false);
            onOpenChange(false);
          }}
        >
          <div className="grid gap-1">
            <Label htmlFor="tier-text-items">Items</Label>
            <Textarea
              id="tier-text-items"
              autoFocus
              rows={6}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={"Fire Dragon\nFrost Knight\nShadow Archer"}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) e.currentTarget.form?.requestSubmit();
              }}
            />
            <p className={cn("text-[12px]", tooMany ? "text-danger" : "text-fg-subtle")}>
              {tooMany ? `Up to ${TIER_LIST_LIMITS.textBatch} at a time.` : names.length === 1 ? "1 item" : `${names.length} items`}
            </p>
          </div>
          <div className="grid gap-1">
            <Label>Add to</Label>
            <Select
              value={tierId}
              onValueChange={setTierId}
              aria-label="Add to"
              options={[{ value: "pool", label: "Unranked" }, ...tiers.map((t) => ({ value: t.id, label: t.label ? `Tier ${t.label}` : "Unnamed tier" }))]}
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Background</Label>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => setColor(null)} aria-pressed={!color} className={cn("h-7 rounded border border-border px-2 text-[12px] text-fg-muted", !color && "ring-2 ring-accent")}>
                Default
              </button>
              {ITEM_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`Background ${c}`}
                  aria-pressed={color === c}
                  className={cn("size-7 rounded border border-black/40", color === c && "ring-2 ring-accent ring-offset-1 ring-offset-surface-2")}
                  style={{ background: c }}
                />
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!names.length || tooMany} loading={busy}>
              Add {names.length > 1 ? `${names.length} items` : "item"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DuplicateDialog({ open, onOpenChange, list, onDone }: { open: boolean; onOpenChange: (open: boolean) => void; list: TierListDTO; onDone: (copy: TierListDTO) => void }) {
  const [name, setName] = useState("");
  const [keep, setKeep] = useState(false);
  useEffect(() => {
    if (open) {
      setName(`${list.name} copy`.slice(0, TIER_LIST_LIMITS.name));
      setKeep(false);
    }
  }, [open, list.name]);
  const duplicate = useRpcMutation("tierList.duplicate", { onSuccess: onDone });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Duplicate tier list" description="Makes a copy in this project with the same tiers, items and pictures. The copy is yours to change.">
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            duplicate.mutate({ listId: list.id, name: name.trim(), keepPlacements: keep });
          }}
        >
          <div className="grid gap-1">
            <Label htmlFor="tier-copy-name">Name</Label>
            <Input id="tier-copy-name" autoFocus value={name} maxLength={TIER_LIST_LIMITS.name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-2.5">
              <input type="radio" name="tier-copy-mode" checked={!keep} onChange={() => setKeep(false)} className="mt-0.5 accent-[var(--accent)]" />
              <span className="min-w-0">
                <span className="block text-[13px] font-medium">Everything unranked</span>
                <span className="block text-[12px] text-fg-muted">A fresh copy to rank yourself, to compare opinions. Notes aren&apos;t copied.</span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-2.5">
              <input type="radio" name="tier-copy-mode" checked={keep} onChange={() => setKeep(true)} className="mt-0.5 accent-[var(--accent)]" />
              <span className="min-w-0">
                <span className="block text-[13px] font-medium">Keep the ranking</span>
                <span className="block text-[12px] text-fg-muted">Every item stays in its tier, with its notes, e.g. to start the next update&apos;s list from this one.</span>
              </span>
            </label>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!name.trim()} loading={duplicate.isPending}>
              Duplicate
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ListSettingsDialog({ open, onOpenChange, list, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; list: TierListDTO; onSaved: (list: TierListDTO) => void }) {
  const [name, setName] = useState(list.name);
  const [description, setDescription] = useState(list.description);
  const [access, setAccess] = useState<TierEditAccess>(list.editAccess);
  useEffect(() => {
    if (open) {
      setName(list.name);
      setDescription(list.description);
      setAccess(list.editAccess);
    }
  }, [open, list.name, list.description, list.editAccess]);
  const update = useRpcMutation("tierList.update", {
    onSuccess: (saved) => {
      onSaved(saved);
      onOpenChange(false);
    },
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Tier list settings">
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            update.mutate({ listId: list.id, name: name.trim(), description: description.trim(), editAccess: access });
          }}
        >
          <div className="grid gap-1">
            <Label htmlFor="tier-settings-name">Name</Label>
            <Input id="tier-settings-name" value={name} maxLength={TIER_LIST_LIMITS.name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="tier-settings-description">Description</Label>
            <Textarea id="tier-settings-description" rows={3} value={description} maxLength={TIER_LIST_LIMITS.description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="grid gap-1">
            <Label>Who can change it</Label>
            <Select
              value={access}
              onValueChange={setAccess}
              aria-label="Who can change it"
              options={[
                { value: "TEAM", label: "Everyone who works on the project" },
                { value: "CREATOR", label: "Only the person who made it (and managers)" },
              ]}
            />
            <p className="text-[12px] text-fg-subtle">Everyone in the project can always see it and export it as an image.</p>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!name.trim()} loading={update.isPending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function fileName(name: string) {
  return `${name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "tier list"}.png`;
}

export function ExportDialog({ open, onOpenChange, view }: { open: boolean; onOpenChange: (open: boolean) => void; view: TierListViewDTO }) {
  const [includeUnranked, setIncludeUnranked] = useState(false);
  const [busy, setBusy] = useState<"download" | "copy" | null>(null);
  const canCopy = typeof window !== "undefined" && "ClipboardItem" in window && Boolean(navigator.clipboard?.write);
  const unranked = view.items.filter((i) => !i.tierId).length;
  const run = async (kind: "download" | "copy") => {
    setBusy(kind);
    try {
      if (kind === "copy") {
        // Safari needs the promise handed to ClipboardItem inside the click.
        await navigator.clipboard.write([new ClipboardItem({ "image/png": renderTierListImage(view, { includeUnranked }) })]);
        toast.success("Image copied. Paste it into Discord or anywhere else.");
      } else {
        const blob = await renderTierListImage(view, { includeUnranked });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName(view.list.name);
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
      onOpenChange(false);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Export as image" description="A PNG of the list as it looks now, to share outside Forge.">
        <div className="grid gap-4">
          <label className="flex cursor-pointer items-center gap-2 text-[13px]">
            <Checkbox checked={includeUnranked} onCheckedChange={(v) => setIncludeUnranked(v === true)} disabled={!unranked} />
            Include unranked items{unranked ? ` (${unranked})` : ""}
          </label>
          <DialogFooter>
            {canCopy ? (
              <Button variant="secondary" loading={busy === "copy"} disabled={Boolean(busy)} onClick={() => run("copy")}>
                <Copy /> Copy image
              </Button>
            ) : null}
            <Button variant="primary" loading={busy === "download"} disabled={Boolean(busy)} onClick={() => run("download")}>
              <Download /> Download PNG
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

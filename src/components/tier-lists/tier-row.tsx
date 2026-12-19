"use client";

import { useDroppable } from "@dnd-kit/core";
import { rectSortingStrategy, SortableContext } from "@dnd-kit/sortable";
import { ArrowDownToLine, ArrowUpToLine, ChevronDown, ChevronUp, ClipboardPaste, Inbox, Plus, Settings, Trash2 } from "lucide-react";
import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { isHexColor, ITEM_SIZE_PX, LABEL_WIDTH_PX, readableTextColor, TIER_COLORS, TIER_LIST_LIMITS, type TierDTO, type TierItemDTO, type TierListSettings } from "@/lib/tier-lists";
import { cn } from "@/lib/utils";
import { useMediaQuery } from "@/hooks/use-media-query";
import { Button } from "../ui/button";
import { Dialog, DialogContent } from "../ui/dialog";
import { Input, Label, Textarea } from "../ui/input";
import { Popover, PopoverAnchor, PopoverContent, Tooltip } from "../ui/menu";
import { TierTile, type TileLook } from "./tier-tile";

export const POOL_ID = "__unranked";

/** Label font size: short labels ("S") big, longer ones smaller. */
function labelSize(label: string, width: number) {
  const longest = Math.max(1, ...label.split(/\s+/).map((w) => w.length));
  return Math.round(Math.max(12, Math.min(width * 0.36, 34, (width * 1.5) / longest)));
}

interface ItemAreaProps {
  containerId: string;
  items: TierItemDTO[];
  look: (item: TierItemDTO) => TileLook;
  canEdit: boolean;
  hiddenIds: ReadonlySet<string>;
  onActivate: (item: TierItemDTO, event: MouseEvent) => void;
  onImageError: () => void;
  settings: TierListSettings;
  empty?: ReactNode;
  className?: string;
}

/** The items of a tier (or the pool): a droppable, sortable, wrapping area. */
export function ItemArea({ containerId, items, look, canEdit, hiddenIds, onActivate, onImageError, settings, empty, className }: ItemAreaProps) {
  const { setNodeRef, isOver } = useDroppable({ id: containerId, data: { type: "container" }, disabled: !canEdit });
  const minHeight = ITEM_SIZE_PX[settings.itemSize] + (settings.captions === "below" ? 16 : 0) + 8;
  return (
    <SortableContext id={containerId} items={items.map((i) => i.id)} strategy={rectSortingStrategy}>
      <div ref={setNodeRef} className={cn("flex min-w-0 flex-1 flex-wrap content-start items-start gap-1 p-1 transition-colors", isOver && "bg-white/[0.04]", className)} style={{ minHeight }}>
        {items.map((item) => (
          <TierTile key={item.id} item={item} look={look(item)} canDrag={canEdit} onActivate={onActivate} hidden={hiddenIds.has(item.id)} onImageError={onImageError} />
        ))}
        {items.length === 0 && empty ? <div className="pointer-events-none flex min-h-[inherit] flex-1 items-center px-2 text-[12px] text-white/35">{empty}</div> : null}
      </div>
    </SortableContext>
  );
}

export interface TierRowActions {
  update: (patch: Partial<Pick<TierDTO, "label" | "note" | "color">>, label?: string) => void;
  move: (to: "up" | "down" | "top" | "bottom") => void;
  addAbove: () => void;
  addBelow: () => void;
  clear: () => void;
  remove: () => void;
  /** Pastes the items copied from a tier list into this tier (absent when nothing is copied). */
  paste?: { count: number; run: () => void };
}

/** One tier: its coloured label, its items, and (for editors) the settings and ↑/↓ controls on the right. */
export function TierRow({
  tier,
  items,
  isFirst,
  isLast,
  canEdit,
  settings,
  fileOver,
  actions,
  ...area
}: Omit<ItemAreaProps, "containerId" | "empty"> & {
  tier: TierDTO;
  isFirst: boolean;
  isLast: boolean;
  fileOver: boolean;
  actions: TierRowActions;
}) {
  const [open, setOpen] = useState(false);
  const narrow = useMediaQuery("(max-width: 639px)");
  const width = LABEL_WIDTH_PX[settings.labelWidth];
  const textColor = readableTextColor(tier.color);
  const labelText = tier.label || " ";
  const label = (
    <div
      className="relative flex shrink-0 flex-col items-center justify-center gap-0.5 self-stretch break-words px-1.5 py-2 text-center"
      style={{ background: tier.color, color: textColor, width: `min(${width}px, 24vw)` }}
    >
      <span className="max-w-full font-semibold leading-tight [overflow-wrap:anywhere]" style={{ fontSize: labelSize(labelText, Math.min(width, 120)) }}>
        {labelText}
      </span>
      {tier.note ? <span className="line-clamp-3 max-w-full text-[11px] leading-tight opacity-75 [overflow-wrap:anywhere]">{tier.note}</span> : null}
      <span className="absolute bottom-0.5 right-1 text-[10px] font-medium tabular-nums opacity-60">{items.length || null}</span>
    </div>
  );
  return (
    <div data-tier-drop={tier.id} className={cn("flex min-w-0 border-b border-black bg-[#1a1a17]", fileOver && "outline outline-2 -outline-offset-2 outline-accent")}>
      <Popover open={open && !narrow} onOpenChange={setOpen}>
        <PopoverAnchor asChild>
          {canEdit ? (
            <button type="button" onClick={() => setOpen(true)} aria-label={`Tier ${tier.label || "without a name"}: edit`} className="flex shrink-0 self-stretch outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent">
              {label}
            </button>
          ) : (
            label
          )}
        </PopoverAnchor>
        {canEdit && !narrow ? (
          <PopoverContent align="start" side="bottom" className="w-[min(300px,calc(100vw-16px))]" onOpenAutoFocus={(e) => e.preventDefault()}>
            <TierSettings tier={tier} count={items.length} isFirst={isFirst} isLast={isLast} actions={actions} close={() => setOpen(false)} autoFocus />
          </PopoverContent>
        ) : null}
      </Popover>
      {canEdit && narrow ? (
        // Phones: a dialog has room for every setting (a popover beside a row would be squeezed).
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent title={tier.label ? `Tier ${tier.label}` : "Tier"} size="sm">
            <TierSettings tier={tier} count={items.length} isFirst={isFirst} isLast={isLast} actions={actions} close={() => setOpen(false)} autoFocus={false} />
          </DialogContent>
        </Dialog>
      ) : null}
      <ItemArea containerId={tier.id} items={items} canEdit={canEdit} settings={settings} {...area} />
      {canEdit ? (
        <div className="flex w-8 shrink-0 flex-col items-center justify-center gap-0.5 bg-black py-1 sm:w-10">
          <Tooltip content="Tier settings">
            <button type="button" onClick={() => setOpen(true)} aria-label={`Settings for tier ${tier.label}`} className="flex size-7 items-center justify-center rounded text-white/90 hover:bg-white/10">
              <Settings className="size-[18px]" />
            </button>
          </Tooltip>
          <button type="button" disabled={isFirst} onClick={() => actions.move("up")} aria-label={`Move tier ${tier.label} up`} className="flex size-7 items-center justify-center rounded text-white/90 hover:bg-white/10 disabled:opacity-25">
            <ChevronUp className="size-5" />
          </button>
          <button type="button" disabled={isLast} onClick={() => actions.move("down")} aria-label={`Move tier ${tier.label} down`} className="flex size-7 items-center justify-center rounded text-white/90 hover:bg-white/10 disabled:opacity-25">
            <ChevronDown className="size-5" />
          </button>
        </div>
      ) : null}
    </div>
  );
}

function TierSettings({
  tier,
  count,
  isFirst,
  isLast,
  actions,
  close,
  autoFocus,
}: {
  tier: TierDTO;
  count: number;
  isFirst: boolean;
  isLast: boolean;
  actions: TierRowActions;
  close: () => void;
  /** Desktop: straight into renaming. Phones: no keyboard until the person taps the field. */
  autoFocus: boolean;
}) {
  const [label, setLabel] = useState(tier.label);
  const [note, setNote] = useState(tier.note);
  const [hex, setHex] = useState(tier.color);
  useEffect(() => setHex(tier.color), [tier.color]);
  const saveLabel = () => actions.update({ label: label.trim() }, "rename tier");
  const saveNote = () => actions.update({ note: note.trim() }, "tier note");
  const setColor = (color: string) => {
    setHex(color);
    if (isHexColor(color)) actions.update({ color: color.toLowerCase() }, "tier colour");
  };
  const run = (fn: () => void) => () => {
    saveLabel();
    saveNote();
    fn();
    close();
  };
  return (
    <div className="grid gap-3">
      <div className="grid gap-1">
        <Label htmlFor={`tier-label-${tier.id}`}>Label</Label>
        <Textarea
          id={`tier-label-${tier.id}`}
          data-inline-edit
          autoFocus={autoFocus}
          rows={2}
          maxLength={TIER_LIST_LIMITS.tierLabel}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onBlur={saveLabel}
          onFocus={(e) => e.currentTarget.select()}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              saveLabel();
              close();
            }
          }}
          placeholder="S, A, Meta…"
        />
      </div>
      <div className="grid gap-1">
        <Label htmlFor={`tier-note-${tier.id}`}>Description</Label>
        <Input
          id={`tier-note-${tier.id}`}
          maxLength={TIER_LIST_LIMITS.tierNote}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={saveNote}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              saveNote();
              close();
            }
          }}
          placeholder="Optional, e.g. Carries any team"
        />
      </div>
      <div className="grid gap-1.5">
        <Label>Colour</Label>
        <div className="grid grid-cols-9 gap-1">
          {TIER_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              aria-label={`Colour ${c}`}
              aria-pressed={tier.color.toLowerCase() === c}
              className={cn("aspect-square rounded border border-black/40", tier.color.toLowerCase() === c && "ring-2 ring-accent ring-offset-1 ring-offset-surface-2")}
              style={{ background: c }}
            />
          ))}
        </div>
        <div className="flex items-center gap-2">
          <input type="color" value={isHexColor(hex) ? hex : tier.color} onChange={(e) => setColor(e.target.value)} aria-label="Pick any colour" className="h-8 w-10 shrink-0 cursor-pointer rounded border border-border bg-transparent" />
          <Input value={hex} onChange={(e) => setColor(e.target.value.startsWith("#") ? e.target.value : `#${e.target.value}`)} maxLength={7} aria-label="Colour code" className="min-w-0 font-mono" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-1.5 border-t border-border pt-3">
        {actions.paste ? (
          <Button size="sm" variant="secondary" onClick={run(actions.paste.run)} className="col-span-2 justify-start">
            <ClipboardPaste /> Paste {actions.paste.count === 1 ? "the copied item" : `${actions.paste.count} copied items`} here
          </Button>
        ) : null}
        <Button size="sm" variant="secondary" onClick={run(actions.addAbove)}>
          <Plus /> Add above
        </Button>
        <Button size="sm" variant="secondary" onClick={run(actions.addBelow)}>
          <Plus /> Add below
        </Button>
        <Button size="sm" variant="ghost" disabled={isFirst} onClick={run(() => actions.move("top"))}>
          <ArrowUpToLine /> To the top
        </Button>
        <Button size="sm" variant="ghost" disabled={isLast} onClick={run(() => actions.move("bottom"))}>
          <ArrowDownToLine /> To the bottom
        </Button>
        <Button size="sm" variant="ghost" disabled={!count} onClick={run(actions.clear)} className="col-span-2 justify-start">
          <Inbox /> Send {count === 1 ? "its item" : count ? `its ${count} items` : "its items"} to Unranked
        </Button>
        <Button size="sm" variant="danger-ghost" onClick={run(actions.remove)} className="col-span-2 justify-start">
          <Trash2 /> Delete tier{count ? " (items go to Unranked)" : ""}
        </Button>
      </div>
    </div>
  );
}

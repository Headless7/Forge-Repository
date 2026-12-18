"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { StickyNote } from "lucide-react";
import type { CSSProperties, MouseEvent } from "react";
import { ITEM_SIZE_PX, readableTextColor, type TierItemDTO, type TierListSettings } from "@/lib/tier-lists";
import { cn } from "@/lib/utils";

const DEFAULT_TILE = "#2a2a2e";

/** Font size that fits a text item's words into its square. */
function textSize(text: string, size: number) {
  return Math.round(Math.max(9, Math.min(size * 0.32, (size * 0.9) / Math.sqrt(text.length + 2))));
}

export interface TileLook {
  settings: TierListSettings;
  /** Matches the search (highlighted) / doesn't (faded); null when not searching. */
  match: boolean | null;
  selected: boolean;
}

/** What an item looks like: its picture (or text on a colour), caption and note marker. */
export function TileFace({
  item,
  settings,
  className,
  style,
  onImageError,
}: {
  item: TierItemDTO;
  settings: TierListSettings;
  className?: string;
  style?: CSSProperties;
  /** The signed picture link expired (a tab left open for hours): reload the list. */
  onImageError?: () => void;
}) {
  const size = ITEM_SIZE_PX[settings.itemSize];
  const background = item.color ?? DEFAULT_TILE;
  const showCaption = Boolean(item.image && item.name) && settings.captions !== "hidden";
  return (
    <span className={cn("relative flex flex-col overflow-hidden rounded-[4px] bg-black/30", className)} style={{ width: size, ...style }}>
      <span className="relative block overflow-hidden" style={{ width: size, height: size, background }}>
        {item.image ? (
          <img
            src={item.image.url}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            onError={onImageError}
            className={cn("pointer-events-none size-full select-none", settings.imageFit === "contain" ? "object-contain" : "object-cover")}
          />
        ) : (
          <span
            className="flex size-full items-center justify-center overflow-hidden break-words px-1 text-center font-semibold leading-tight [overflow-wrap:anywhere]"
            style={{ color: readableTextColor(background), fontSize: textSize(item.name, size) }}
          >
            <span className="line-clamp-5">{item.name}</span>
          </span>
        )}
        {showCaption && settings.captions === "overlay" ? (
          <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/85 to-transparent px-1 pb-0.5 pt-3 text-center text-[11px] font-medium leading-tight text-white">{item.name}</span>
        ) : null}
        {item.note ? (
          <span className="absolute right-0.5 top-0.5 flex size-4 items-center justify-center rounded-sm bg-black/60 text-white" aria-hidden>
            <StickyNote className="size-2.5" />
          </span>
        ) : null}
      </span>
      {showCaption && settings.captions === "below" ? (
        <span className="block truncate bg-black/50 px-1 py-px text-center text-[11px] font-medium leading-4 text-white" style={{ width: size }}>
          {item.name}
        </span>
      ) : null}
    </span>
  );
}

/** A draggable item. Click (or tap) opens it; with Shift/Ctrl, or in selection mode, it toggles the selection. */
export function TierTile({
  item,
  look,
  canDrag,
  onActivate,
  hidden,
  onImageError,
}: {
  item: TierItemDTO;
  look: TileLook;
  canDrag: boolean;
  onActivate: (item: TierItemDTO, event: MouseEvent) => void;
  /** Another selected item is being dragged with this one: leave the gap empty. */
  hidden?: boolean;
  onImageError?: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id, data: { type: "item" }, disabled: !canDrag });
  const label = item.name || "Picture";
  return (
    <button
      type="button"
      ref={setNodeRef}
      // Read-only viewers still open items: no "disabled sortable" semantics for them.
      {...(canDrag ? { ...attributes, ...listeners } : {})}
      data-tier-item={item.id}
      aria-label={item.note ? `${label}. Note: ${item.note}` : label}
      aria-pressed={look.selected || undefined}
      title={item.note ? `${label}\n\n${item.note}` : label}
      onClick={(event) => onActivate(item, event)}
      onContextMenu={(event) => {
        // A long press on touch screens would open the browser menu over the drag.
        if (canDrag && event.nativeEvent instanceof PointerEvent && event.nativeEvent.pointerType === "touch") event.preventDefault();
      }}
      style={{ transform: CSS.Translate.toString(transform), transition, touchAction: canDrag ? "manipulation" : undefined, WebkitTouchCallout: "none" }}
      className={cn(
        "relative shrink-0 select-none rounded-[5px] outline-none transition-[opacity,box-shadow] focus-visible:ring-2 focus-visible:ring-accent",
        canDrag ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
        isDragging && "opacity-30",
        hidden && "hidden",
        look.selected && "ring-2 ring-accent ring-offset-1 ring-offset-black",
        look.match === true && "ring-2 ring-yellow-300",
        look.match === false && "opacity-25",
      )}
    >
      <TileFace item={item} settings={look.settings} onImageError={onImageError} />
    </button>
  );
}

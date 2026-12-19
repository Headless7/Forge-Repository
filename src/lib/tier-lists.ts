/**
 * Tier lists: shared by the server (validation, enforcement) and the client (editor, export).
 *
 * A tier list belongs to a project. It has any number of tiers (rows with a label and a colour) and
 * items (a picture, a piece of text, or both) that sit in a tier or in the unranked pool below.
 * Order inside a tier uses sparse positions (see positions.ts), so a move only touches the moved items.
 */
import { roleHas } from "./permissions";
import { POSITION_GAP } from "./positions";

export const TIER_LIST_LIMITS = {
  name: 80,
  description: 500,
  tiers: 60,
  tierLabel: 80,
  tierNote: 200,
  items: 1500,
  itemName: 120,
  itemNote: 1000,
  /** Text items added in one go ("one per line"). */
  textBatch: 200,
  /** Items copied and pasted in one go (a whole list is better duplicated). */
  copyBatch: 500,
  /** Upload size of one picture, before it's shrunk and stored as WebP. */
  imageBytes: 12 * 1024 * 1024,
} as const;

/** Stored pictures are at most this many pixels on their longest side. */
export const TIER_IMAGE_MAX_SIDE = 512;

export const TIER_EDIT_ACCESS = ["TEAM", "CREATOR"] as const;
export type TierEditAccess = (typeof TIER_EDIT_ACCESS)[number];

export const ITEM_SIZES = ["S", "M", "L", "XL"] as const;
export type ItemSize = (typeof ITEM_SIZES)[number];
export const ITEM_SIZE_PX: Record<ItemSize, number> = { S: 56, M: 80, L: 104, XL: 136 };
export const ITEM_SIZE_LABELS: Record<ItemSize, string> = { S: "Small", M: "Medium", L: "Large", XL: "Extra large" };

export const CAPTION_MODES = ["hidden", "below", "overlay"] as const;
export type CaptionMode = (typeof CAPTION_MODES)[number];
export const CAPTION_LABELS: Record<CaptionMode, string> = { hidden: "Hidden", below: "Below the picture", overlay: "On the picture" };

export const IMAGE_FITS = ["cover", "contain"] as const;
export type ImageFit = (typeof IMAGE_FITS)[number];
export const IMAGE_FIT_LABELS: Record<ImageFit, string> = { cover: "Fill the tile", contain: "Show the whole picture" };

export const LABEL_WIDTHS = ["S", "M", "L"] as const;
export type LabelWidth = (typeof LABEL_WIDTHS)[number];
export const LABEL_WIDTH_PX: Record<LabelWidth, number> = { S: 72, M: 112, L: 168 };
export const LABEL_WIDTH_LABELS: Record<LabelWidth, string> = { S: "Narrow", M: "Medium", L: "Wide" };

export interface TierListSettings {
  itemSize: ItemSize;
  captions: CaptionMode;
  imageFit: ImageFit;
  labelWidth: LabelWidth;
}

export const DEFAULT_TIER_SETTINGS: TierListSettings = { itemSize: "M", captions: "below", imageFit: "cover", labelWidth: "M" };

/** Stored settings with anything missing or unknown replaced by the default. */
export function normalizeTierSettings(value: Partial<TierListSettings> | null | undefined): TierListSettings {
  const v = value ?? {};
  return {
    itemSize: ITEM_SIZES.includes(v.itemSize as ItemSize) ? (v.itemSize as ItemSize) : DEFAULT_TIER_SETTINGS.itemSize,
    captions: CAPTION_MODES.includes(v.captions as CaptionMode) ? (v.captions as CaptionMode) : DEFAULT_TIER_SETTINGS.captions,
    imageFit: IMAGE_FITS.includes(v.imageFit as ImageFit) ? (v.imageFit as ImageFit) : DEFAULT_TIER_SETTINGS.imageFit,
    labelWidth: LABEL_WIDTHS.includes(v.labelWidth as LabelWidth) ? (v.labelWidth as LabelWidth) : DEFAULT_TIER_SETTINGS.labelWidth,
  };
}

/** The classic tier colours, top to bottom, then neutrals and a few darker ones. */
export const TIER_COLORS = [
  "#ff7f7f",
  "#ffbf7f",
  "#ffdf7f",
  "#ffff7f",
  "#bfff7f",
  "#7fff7f",
  "#7fffff",
  "#7fbfff",
  "#7f7fff",
  "#ff7fff",
  "#bf7fbf",
  "#e0e0e0",
  "#a3a3a3",
  "#5c5c5c",
  "#1f1f1f",
  "#d94848",
  "#3b82f6",
  "#16a34a",
] as const;

/** Tier colour for the n-th row when someone adds one (cycles through the classic run). */
export function tierColorAt(index: number): string {
  return TIER_COLORS[((index % 11) + 11) % 11]!;
}

/** Item tile backgrounds for text items (and behind transparent pictures). */
export const ITEM_COLORS = ["#2a2a2e", "#3f3f46", "#7f1d1d", "#9a3412", "#854d0e", "#3f6212", "#065f46", "#155e75", "#1e3a8a", "#4c1d95", "#831843", "#f5f5f5"] as const;

export const TIER_PRESETS = {
  classic: { label: "S to D", description: "S, A, B, C, D", tiers: ["S", "A", "B", "C", "D"] },
  sf: { label: "S to F", description: "S, A, B, C, D, F", tiers: ["S", "A", "B", "C", "D", "F"] },
  extended: { label: "SS to D", description: "SS, S+, S, A, B, C, D", tiers: ["SS", "S+", "S", "A", "B", "C", "D"] },
  meta: { label: "Meta", description: "Meta, Strong, Good, Niche, Weak", tiers: ["Meta", "Strong", "Good", "Niche", "Weak"] },
  numbers: { label: "1 to 5", description: "1, 2, 3, 4, 5", tiers: ["1", "2", "3", "4", "5"] },
  blank: { label: "Blank", description: "Three empty tiers to name yourself", tiers: ["", "", ""] },
} as const;
export type TierPreset = keyof typeof TIER_PRESETS;
export const TIER_PRESET_IDS = Object.keys(TIER_PRESETS) as [TierPreset, ...TierPreset[]];

/** Tiers a new list starts with: the preset's labels in the classic colours. */
export function presetTiers(preset: TierPreset): Array<{ label: string; color: string }> {
  const labels = TIER_PRESETS[preset].tiers;
  // Short presets keep the red→green run (the last row green, like the classic five).
  return labels.map((label, i) => ({ label, color: labels.length <= 5 ? TIER_COLORS[i]! : tierColorAt(i) }));
}

// ── Colours ─────────────────────────────────────────────────────────────────

const HEX = /^#[0-9a-f]{6}$/i;
export const isHexColor = (value: string) => HEX.test(value);

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** Black or white, whichever reads better on `background`. */
export function readableTextColor(background: string): "#111111" | "#ffffff" {
  if (!isHexColor(background)) return "#ffffff";
  // Contrast against near-black (#111) vs white; pick the larger.
  const l = luminance(background);
  const onDark = (l + 0.05) / (0.0056 + 0.05);
  const onLight = 1.05 / (l + 0.05);
  return onDark >= onLight ? "#111111" : "#ffffff";
}

// ── Permissions ─────────────────────────────────────────────────────────────

export interface TierListPermissions {
  canView: boolean;
  /** Add, move, rename and remove tiers and items. */
  canEdit: boolean;
  /** Rename the list, change who can edit it, archive and delete it. */
  canManage: boolean;
}

export interface TierListPermissionInput {
  role: string;
  userId: string;
  list: { createdById: string | null; editAccess: TierEditAccess; archived: boolean };
  /** The project is archived: everything is read-only. */
  projectArchived?: boolean;
}

/**
 * Everyone who works on cards can make tier lists. A list is open to the whole team unless its
 * creator keeps it to themselves (CREATOR); managers can always change any list. Viewers only look.
 */
export function tierListPermissions({ role, userId, list, projectArchived }: TierListPermissionInput): TierListPermissions {
  const isCreator = Boolean(list.createdById) && list.createdById === userId;
  const manager = roleHas(role, "tierlist.manage");
  const worker = roleHas(role, "tierlist.create");
  const canManage = !projectArchived && (manager || (worker && isCreator));
  const canEdit = !projectArchived && !list.archived && (manager || (worker && (isCreator || list.editAccess === "TEAM")));
  return { canView: roleHas(role, "project.view"), canEdit, canManage };
}

// ── DTOs ────────────────────────────────────────────────────────────────────

export interface TierDTO {
  id: string;
  label: string;
  /** A line under the label ("Carries any team", "Only with buffs"). */
  note: string;
  color: string;
  position: number;
}

export interface TierItemDTO {
  id: string;
  /** Null: in the unranked pool. */
  tierId: string | null;
  position: number;
  /** The caption, or the text of a text item. */
  name: string;
  /** Why it's placed here: shown on hover and in the item's details. */
  note: string;
  /** Background of a text item (and behind transparent pictures); null = default. */
  color: string | null;
  image: { url: string; width: number; height: number } | null;
  createdById: string | null;
}

export interface TierListDTO {
  id: string;
  projectId: string;
  slug: string;
  name: string;
  description: string;
  settings: TierListSettings;
  editAccess: TierEditAccess;
  createdById: string | null;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TierListViewDTO {
  project: { id: string; name: string; icon: string; archived: boolean };
  list: TierListDTO;
  tiers: TierDTO[];
  items: TierItemDTO[];
  /** canCreate: may make tier lists in the project (and so duplicate this one, even when it's locked). */
  viewer: { userId: string; permissions: TierListPermissions; canCreate: boolean };
}

export interface TierListSummaryDTO extends TierListDTO {
  tierCount: number;
  itemCount: number;
  rankedCount: number;
  /** The first few tiers with a few of their pictures, for the list's thumbnail. */
  preview: Array<{ color: string; label: string; items: Array<{ url: string | null; name: string; color: string | null }> }>;
  permissions: TierListPermissions;
}

export interface TierListIndexDTO {
  project: { id: string; name: string; icon: string; archived: boolean };
  lists: TierListSummaryDTO[];
  canCreate: boolean;
}

// ── Ordering ────────────────────────────────────────────────────────────────

export interface Placement {
  itemId: string;
  tierId: string | null;
  position: number;
}

type Positioned = { id: string; tierId: string | null; position: number };

/** Items of one tier (null = unranked) in order. Ties (two people dropping at once) fall back to id order. */
export function itemsIn<T extends Positioned>(items: readonly T[], tierId: string | null): T[] {
  return items.filter((i) => i.tierId === tierId).sort((a, b) => a.position - b.position || (a.id < b.id ? -1 : 1));
}

/**
 * Where `movedIds` land when dropped into `tierId` at `index` (counted among the tier's other items),
 * keeping their given order. Returns only the placements that change; when the gap left is too small
 * the whole tier is respaced.
 */
export function planPlacement(items: readonly Positioned[], movedIds: readonly string[], tierId: string | null, index: number): Placement[] {
  const moving = new Set(movedIds);
  const others = itemsIn(items, tierId).filter((i) => !moving.has(i.id));
  const at = Math.max(0, Math.min(others.length, Math.floor(index)));
  const prev = at > 0 ? others[at - 1]!.position : null;
  const next = at < others.length ? others[at]!.position : null;
  const count = movedIds.length;
  let positions: number[] | null;
  if (prev === null && next === null) positions = movedIds.map((_, i) => (i + 1) * POSITION_GAP);
  else if (prev === null) positions = movedIds.map((_, i) => next! - (count - i) * POSITION_GAP);
  else if (next === null) positions = movedIds.map((_, i) => prev + (i + 1) * POSITION_GAP);
  else {
    const step = (next - prev) / (count + 1);
    positions = step > 1e-6 ? movedIds.map((_, i) => prev + (i + 1) * step) : null;
  }
  if (positions) return movedIds.map((itemId, i) => ({ itemId, tierId, position: positions[i]! }));
  // Respace the whole tier with the moved items in their slot.
  const order = [...others.slice(0, at).map((i) => i.id), ...movedIds, ...others.slice(at).map((i) => i.id)];
  const current = new Map(items.map((i) => [i.id, i]));
  return order
    .map((itemId, i) => ({ itemId, tierId, position: (i + 1) * POSITION_GAP }))
    .filter((p) => {
      const c = current.get(p.itemId);
      return !c || c.tierId !== p.tierId || c.position !== p.position;
    });
}

/** Applies placements to a list of items (optimistic updates and undo). */
export function applyPlacements<T extends Positioned & { id: string }>(items: readonly T[], placements: readonly Placement[]): T[] {
  if (!placements.length) return items as T[];
  const byId = new Map(placements.map((p) => [p.itemId, p]));
  return items.map((i) => {
    const p = byId.get(i.id);
    return p ? { ...i, tierId: p.tierId, position: p.position } : i;
  });
}

/** "Fire_dragon-v2.png" → "Fire dragon v2": a caption from a file name. */
export function nameFromFile(filename: string): string {
  const base = filename.replace(/\.[a-z0-9]{2,5}$/i, "");
  const spaced = base.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return spaced.slice(0, TIER_LIST_LIMITS.itemName);
}

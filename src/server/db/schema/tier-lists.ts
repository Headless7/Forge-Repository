import { doublePrecision, index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { TierListSettings } from "@/lib/tier-lists";
import { users } from "./auth";
import { createdAt, pk, tsz, updatedAt } from "./columns";
import { projects } from "./studio";

/** Same values as lib/tier-lists (kept here so the schema has no runtime imports outside this folder). */
const TIER_EDIT_ACCESS = ["TEAM", "CREATOR"] as const;
const DEFAULT_TIER_SETTINGS: TierListSettings = { itemSize: "M", captions: "below", imageFit: "cover", labelWidth: "M" };

/** A ranking board beside the project's boards: tiers (rows) of items (pictures or text). */
export const tierLists = pgTable(
  "tier_lists",
  {
    id: pk(),
    projectId: uuid()
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    /** Stable address inside the project: /studio/project/t/<slug>. */
    slug: text().notNull(),
    name: text().notNull(),
    description: text().notNull().default(""),
    settings: jsonb().$type<TierListSettings>().notNull().default(DEFAULT_TIER_SETTINGS),
    /** TEAM: everyone who works on cards edits it. CREATOR: only its creator (and managers). */
    editAccess: text({ enum: TIER_EDIT_ACCESS }).notNull().default("TEAM"),
    archivedAt: tsz(),
    archivedById: uuid().references(() => users.id, { onDelete: "set null" }),
    createdById: uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("tier_lists_project_slug_uq").on(t.projectId, t.slug), index("tier_lists_project_idx").on(t.projectId, t.updatedAt)],
);

/** One row of a tier list. Deleted rows are kept briefly (deletedAt) so a delete can be undone. */
export const tierListTiers = pgTable(
  "tier_list_tiers",
  {
    id: pk(),
    listId: uuid()
      .notNull()
      .references(() => tierLists.id, { onDelete: "cascade" }),
    label: text().notNull().default(""),
    note: text().notNull().default(""),
    color: text().notNull(),
    position: doublePrecision().notNull(),
    deletedAt: tsz(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("tier_list_tiers_list_idx").on(t.listId, t.position)],
);

/**
 * Something being ranked: a picture (with an optional caption), a piece of text, or both. tierId null
 * = the unranked pool. Pictures are stored once and may be shared by duplicated lists, so a file is
 * only removed when no item points at it any more (see purge.unitReferenced).
 */
export const tierListItems = pgTable(
  "tier_list_items",
  {
    id: pk(),
    listId: uuid()
      .notNull()
      .references(() => tierLists.id, { onDelete: "cascade" }),
    projectId: uuid()
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    tierId: uuid().references(() => tierListTiers.id, { onDelete: "set null" }),
    position: doublePrecision().notNull(),
    name: text().notNull().default(""),
    note: text().notNull().default(""),
    color: text(),
    imageKey: text(),
    imageWidth: integer(),
    imageHeight: integer(),
    deletedAt: tsz(),
    createdById: uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("tier_list_items_list_idx").on(t.listId, t.tierId, t.position), index("tier_list_items_image_idx").on(t.imageKey)],
);

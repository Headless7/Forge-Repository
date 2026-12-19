/**
 * Tier lists: ranking boards beside a project's boards (units, maps, weapons…). A list has tiers
 * (rows) and items (pictures, text or both) that sit in a tier or in the unranked pool.
 *
 * Moves are written as exact placements (tier + position) computed by the client with the shared
 * planPlacement, so undo and redo replay them exactly. Deleted tiers and items are kept for a while
 * (deletedAt) so a delete can be undone, then purged with their pictures.
 */
import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, lte, sql } from "drizzle-orm";
import { roleHas } from "@/lib/permissions";
import { POSITION_GAP } from "@/lib/positions";
import { slugify } from "@/lib/slugs";
import {
  DEFAULT_TIER_SETTINGS,
  normalizeTierSettings,
  presetTiers,
  TIER_LIST_LIMITS,
  tierColorAt,
  tierListPermissions,
  type Placement,
  type TierDTO,
  type TierEditAccess,
  type TierItemDTO,
  type TierListDTO,
  type TierListIndexDTO,
  type TierListPermissions,
  type TierListSettings,
  type TierListSummaryDTO,
  type TierListViewDTO,
  type TierPreset,
} from "@/lib/tier-lists";
import { requireProject, type ProjectAccess } from "../access";
import { now } from "../clock";
import { db, type Executor } from "../db";
import { tierListItems, tierLists, tierListTiers } from "../db/schema";
import { AppError, conflict, forbidden, invalid, notFound } from "../errors";
import { renderTierImage } from "../media/process";
import { storage, tierImageKey } from "../storage";
import { logActivity } from "./activity";
import type { Actor } from "./context";
import { Effects } from "./effects";
import { enqueueStorageCleanup, scheduleStorageCleanup } from "./purge";

type ListRow = typeof tierLists.$inferSelect;
type TierRow = typeof tierListTiers.$inferSelect;
type ItemRow = typeof tierListItems.$inferSelect;

/** How long a deleted tier or item can still be brought back with Undo. */
const UNDO_WINDOW_MS = 60 * 60 * 1000;

export interface TierListAccess {
  access: ProjectAccess;
  list: ListRow;
  perms: TierListPermissions;
}

function permsFor(access: ProjectAccess, list: ListRow): TierListPermissions {
  return tierListPermissions({
    role: access.role,
    userId: access.userId,
    list: { createdById: list.createdById, editAccess: list.editAccess, archived: Boolean(list.archivedAt) },
    projectArchived: Boolean(access.project.archivedAt),
  });
}

/** Resolves a tier list through the caller's project access (NOT_FOUND outside it). */
export async function requireTierList(userId: string, listId: string, ex: Executor = db): Promise<TierListAccess> {
  const [list] = await ex.select().from(tierLists).where(eq(tierLists.id, listId)).limit(1);
  if (!list) throw notFound("Tier list");
  const access = await requireProject(userId, list.projectId, "project.view", ex).catch(() => {
    throw notFound("Tier list");
  });
  return { access, list, perms: permsFor(access, list) };
}

function assertEdit(ctx: TierListAccess) {
  if (ctx.perms.canEdit) return;
  if (ctx.access.project.archivedAt) throw forbidden("This project is archived. Restore it from project settings to make changes.");
  if (ctx.list.archivedAt) throw forbidden("This tier list is archived. Restore it to make changes.");
  throw forbidden(ctx.list.editAccess === "CREATOR" ? "Only the person who made this tier list (and managers) can change it." : "You don't have permission to change this tier list.");
}

function assertManage(ctx: TierListAccess) {
  if (!ctx.perms.canManage) throw forbidden("Only the person who made this tier list (and managers) can do that.");
}

export function listToDTO(l: ListRow): TierListDTO {
  return {
    id: l.id,
    projectId: l.projectId,
    slug: l.slug,
    name: l.name,
    description: l.description,
    settings: normalizeTierSettings(l.settings),
    editAccess: l.editAccess,
    createdById: l.createdById,
    archived: Boolean(l.archivedAt),
    createdAt: l.createdAt.toISOString(),
    updatedAt: l.updatedAt.toISOString(),
  };
}

const tierToDTO = (t: TierRow): TierDTO => ({ id: t.id, label: t.label, note: t.note, color: t.color, position: t.position });

async function itemToDTO(i: ItemRow): Promise<TierItemDTO> {
  return {
    id: i.id,
    tierId: i.tierId,
    position: i.position,
    name: i.name,
    note: i.note,
    color: i.color,
    image: i.imageKey ? { url: await storage().signedUrl(i.imageKey), width: i.imageWidth ?? 0, height: i.imageHeight ?? 0 } : null,
    createdById: i.createdById,
  };
}

const projectSummary = (access: ProjectAccess) => ({ id: access.project.id, name: access.project.name, icon: access.project.icon, archived: Boolean(access.project.archivedAt) });

function liveTiers(listId: string, ex: Executor = db) {
  return ex
    .select()
    .from(tierListTiers)
    .where(and(eq(tierListTiers.listId, listId), isNull(tierListTiers.deletedAt)))
    .orderBy(asc(tierListTiers.position), asc(tierListTiers.createdAt));
}

function liveItems(listId: string, ex: Executor = db) {
  return ex
    .select()
    .from(tierListItems)
    .where(and(eq(tierListItems.listId, listId), isNull(tierListItems.deletedAt)))
    .orderBy(asc(tierListItems.position), asc(tierListItems.id));
}

/** Marks the list as changed (it sorts the index) and tells the project's open pages. */
async function touch(tx: Executor, listId: string) {
  await tx.update(tierLists).set({ updatedAt: now() }).where(eq(tierLists.id, listId));
}

function announce(ctx: TierListAccess, actor: Actor) {
  new Effects().tierLists(ctx.list.projectId).flush(actor.clientId);
}

/** Call inside a transaction: the lock (held until commit) stops two lists taking the same free slug at once. */
async function uniqueSlug(tx: Executor, projectId: string, base: string, excludeId?: string): Promise<string> {
  const root = slugify(base) || "tier-list";
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`tier-list-slugs:${projectId}`}, 0))`);
  const rows = await tx.select({ id: tierLists.id, slug: tierLists.slug }).from(tierLists).where(eq(tierLists.projectId, projectId));
  const taken = new Set(rows.filter((r) => r.id !== excludeId).map((r) => r.slug));
  let candidate = root;
  for (let n = 2; taken.has(candidate); n++) candidate = `${root}-${n}`;
  return candidate;
}

// ── Reading ─────────────────────────────────────────────────────────────────

export async function getTierListView(actor: Actor, listId: string): Promise<TierListViewDTO> {
  const ctx = await requireTierList(actor.userId, listId);
  const [tiers, items] = await Promise.all([liveTiers(listId), liveItems(listId)]);
  const tierIds = new Set(tiers.map((t) => t.id));
  return {
    project: projectSummary(ctx.access),
    list: listToDTO(ctx.list),
    tiers: tiers.map(tierToDTO),
    // An item whose tier was deleted meanwhile (a race) shows as unranked.
    items: await Promise.all(items.map(async (i) => ({ ...(await itemToDTO(i)), tierId: i.tierId && tierIds.has(i.tierId) ? i.tierId : null }))),
    viewer: { userId: actor.userId, permissions: ctx.perms, canCreate: !ctx.access.project.archivedAt && roleHas(ctx.access.role, "tierlist.create") },
  };
}

export async function findTierListIdBySlug(actor: Actor, projectId: string, slug: string): Promise<string> {
  await requireProject(actor.userId, projectId, "project.view");
  const [row] = await db
    .select({ id: tierLists.id })
    .from(tierLists)
    .where(and(eq(tierLists.projectId, projectId), eq(tierLists.slug, slug)))
    .limit(1);
  if (!row) throw notFound("Tier list");
  return row.id;
}

const PREVIEW_TIERS = 4;
const PREVIEW_ITEMS = 6;

/** Every tier list of the project (archived ones too, flagged), newest change first, with a small preview each. */
export async function getTierListIndex(actor: Actor, projectId: string): Promise<TierListIndexDTO> {
  const access = await requireProject(actor.userId, projectId, "project.view");
  const lists = await db.select().from(tierLists).where(eq(tierLists.projectId, projectId)).orderBy(desc(tierLists.updatedAt));
  const ids = lists.map((l) => l.id);
  // Lists can hold well over a thousand items each and this reloads on every change in the project:
  // count in SQL and read only the few items each thumbnail shows.
  const [tiers, counts] = ids.length
    ? await Promise.all([
        db
          .select({ id: tierListTiers.id, listId: tierListTiers.listId, color: tierListTiers.color, label: tierListTiers.label })
          .from(tierListTiers)
          .where(and(inArray(tierListTiers.listId, ids), isNull(tierListTiers.deletedAt)))
          .orderBy(asc(tierListTiers.position), asc(tierListTiers.createdAt)),
        db
          .select({ listId: tierListItems.listId, total: sql<number>`count(*)::int`, ranked: sql<number>`count(${tierListTiers.id})::int` })
          .from(tierListItems)
          .leftJoin(tierListTiers, and(eq(tierListTiers.id, tierListItems.tierId), isNull(tierListTiers.deletedAt)))
          .where(and(inArray(tierListItems.listId, ids), isNull(tierListItems.deletedAt)))
          .groupBy(tierListItems.listId),
      ])
    : [[], []];
  const previewTiers = new Map(ids.map((id) => [id, tiers.filter((t) => t.listId === id).slice(0, PREVIEW_TIERS)]));
  const previewTierIds = [...previewTiers.values()].flat().map((t) => t.id);
  const ranked = db
    .select({
      tierId: tierListItems.tierId,
      name: tierListItems.name,
      color: tierListItems.color,
      imageKey: tierListItems.imageKey,
      rn: sql<number>`row_number() over (partition by ${tierListItems.tierId} order by ${tierListItems.position}, ${tierListItems.id})`.as("rn"),
    })
    .from(tierListItems)
    .where(and(inArray(tierListItems.tierId, previewTierIds), isNull(tierListItems.deletedAt)))
    .as("ranked");
  const previewItems = previewTierIds.length ? await db.select().from(ranked).where(lte(ranked.rn, PREVIEW_ITEMS)).orderBy(asc(ranked.rn)) : [];
  const countOf = new Map(counts.map((c) => [c.listId, c]));
  const summaries = await Promise.all(
    lists.map(async (list): Promise<TierListSummaryDTO> => {
      const preview = await Promise.all(
        (previewTiers.get(list.id) ?? []).map(async (t) => ({
          color: t.color,
          label: t.label,
          items: await Promise.all(
            previewItems
              .filter((i) => i.tierId === t.id)
              .map(async (i) => ({ url: i.imageKey ? await storage().signedUrl(i.imageKey) : null, name: i.name, color: i.color })),
          ),
        })),
      );
      return {
        ...listToDTO(list),
        tierCount: tiers.filter((t) => t.listId === list.id).length,
        itemCount: countOf.get(list.id)?.total ?? 0,
        rankedCount: countOf.get(list.id)?.ranked ?? 0,
        preview,
        permissions: permsFor(access, list),
      };
    }),
  );
  return { project: projectSummary(access), lists: summaries, canCreate: !access.project.archivedAt && roleHas(access.role, "tierlist.create") };
}

// ── Lists ───────────────────────────────────────────────────────────────────

export interface CreateTierListInput {
  projectId: string;
  name: string;
  description?: string;
  preset?: TierPreset;
}

export async function createTierList(actor: Actor, input: CreateTierListInput): Promise<TierListDTO> {
  const access = await requireProject(actor.userId, input.projectId, "tierlist.create");
  const name = input.name.trim();
  if (!name) throw invalid("Give the tier list a name.");
  const row = await db.transaction(async (tx) => {
    const [list] = await tx
      .insert(tierLists)
      .values({
        projectId: access.project.id,
        slug: await uniqueSlug(tx, access.project.id, name),
        name,
        description: input.description?.trim() ?? "",
        settings: DEFAULT_TIER_SETTINGS,
        createdById: actor.userId,
      })
      .returning();
    const tiers = presetTiers(input.preset ?? "classic");
    if (tiers.length) await tx.insert(tierListTiers).values(tiers.map((t, i) => ({ listId: list!.id, label: t.label, color: t.color, position: (i + 1) * POSITION_GAP })));
    await logActivity(tx, { studioId: access.studioId, projectId: access.project.id, actorId: actor.userId, type: "tierlist.created", data: { listName: list!.name, listSlug: list!.slug } });
    return list!;
  });
  new Effects().tierLists(access.project.id).flush(actor.clientId);
  return listToDTO(row);
}

export interface UpdateTierListInput {
  listId: string;
  name?: string;
  description?: string;
  settings?: Partial<TierListSettings>;
  editAccess?: TierEditAccess;
  archived?: boolean;
}

export async function updateTierList(actor: Actor, input: UpdateTierListInput): Promise<TierListDTO> {
  const ctx = await requireTierList(actor.userId, input.listId);
  const { list, access } = ctx;
  // Display settings belong to editing; the name, who can edit and archiving to the list's owner.
  if (input.name !== undefined || input.description !== undefined || input.editAccess !== undefined || input.archived !== undefined) assertManage(ctx);
  if (input.settings !== undefined) assertEdit(ctx);
  if (list.archivedAt && input.archived !== false && (input.name !== undefined || input.description !== undefined || input.editAccess !== undefined)) {
    throw forbidden("This tier list is archived. Restore it to make changes.");
  }
  const row = await db.transaction(async (tx) => {
    const patch: Partial<typeof tierLists.$inferInsert> = {};
    if (input.name !== undefined && input.name.trim() && input.name.trim() !== list.name) {
      patch.name = input.name.trim();
      patch.slug = await uniqueSlug(tx, list.projectId, patch.name, list.id);
      await logActivity(tx, { studioId: access.studioId, projectId: list.projectId, actorId: actor.userId, type: "tierlist.renamed", data: { from: list.name, to: patch.name, listSlug: patch.slug } });
    }
    if (input.description !== undefined) patch.description = input.description.trim();
    if (input.settings !== undefined) patch.settings = normalizeTierSettings({ ...normalizeTierSettings(list.settings), ...input.settings });
    if (input.editAccess !== undefined) patch.editAccess = input.editAccess;
    if (input.archived !== undefined && input.archived !== Boolean(list.archivedAt)) {
      patch.archivedAt = input.archived ? now() : null;
      patch.archivedById = input.archived ? actor.userId : null;
      await logActivity(tx, { studioId: access.studioId, projectId: list.projectId, actorId: actor.userId, type: input.archived ? "tierlist.archived" : "tierlist.restored", data: { listName: list.name, listSlug: list.slug } });
    }
    if (!Object.keys(patch).length) return list;
    const [updated] = await tx.update(tierLists).set(patch).where(eq(tierLists.id, list.id)).returning();
    return updated!;
  });
  announce(ctx, actor);
  return listToDTO(row);
}

export interface DuplicateTierListInput {
  listId: string;
  name: string;
  /** Keep every item where it is (true), or start the copy with everything unranked (false). */
  keepPlacements: boolean;
}

/** A copy in the same project (tiers, items, notes and pictures, which the copies share). */
export async function duplicateTierList(actor: Actor, input: DuplicateTierListInput): Promise<TierListDTO> {
  const source = await requireTierList(actor.userId, input.listId);
  const access = await requireProject(actor.userId, source.list.projectId, "tierlist.create");
  const name = input.name.trim() || `${source.list.name} copy`;
  const row = await db.transaction(async (tx) => {
    const [tiers, items] = await Promise.all([liveTiers(source.list.id, tx), liveItems(source.list.id, tx)]);
    const [list] = await tx
      .insert(tierLists)
      .values({
        projectId: source.list.projectId,
        slug: await uniqueSlug(tx, source.list.projectId, name),
        name,
        description: source.list.description,
        settings: normalizeTierSettings(source.list.settings),
        createdById: actor.userId,
      })
      .returning();
    const tierMap = new Map<string, string>();
    if (tiers.length) {
      const created = await tx
        .insert(tierListTiers)
        .values(tiers.map((t) => ({ listId: list!.id, label: t.label, note: t.note, color: t.color, position: t.position })))
        .returning({ id: tierListTiers.id });
      tiers.forEach((t, i) => tierMap.set(t.id, created[i]!.id));
    }
    if (items.length) {
      // Unranked copies keep the source's order: ranked items first, top tier down, then the pool.
      const order = input.keepPlacements
        ? items
        : [...tiers.flatMap((t) => items.filter((i) => i.tierId === t.id)), ...items.filter((i) => !i.tierId || !tierMap.has(i.tierId))];
      await tx.insert(tierListItems).values(
        order.map((i, n) => ({
          listId: list!.id,
          projectId: list!.projectId,
          tierId: input.keepPlacements && i.tierId ? (tierMap.get(i.tierId) ?? null) : null,
          position: input.keepPlacements ? i.position : (n + 1) * POSITION_GAP,
          name: i.name,
          note: input.keepPlacements ? i.note : "",
          color: i.color,
          imageKey: i.imageKey,
          imageWidth: i.imageWidth,
          imageHeight: i.imageHeight,
          createdById: i.createdById,
        })),
      );
    }
    await logActivity(tx, { studioId: access.studioId, projectId: list!.projectId, actorId: actor.userId, type: "tierlist.created", data: { listName: list!.name, listSlug: list!.slug, from: source.list.name } });
    return list!;
  });
  new Effects().tierLists(row.projectId).flush(actor.clientId);
  return listToDTO(row);
}

/** Permanently deletes an archived list with its tiers and items; pictures no other list uses are removed. */
export async function deleteTierList(actor: Actor, input: { listId: string }): Promise<{ ok: true }> {
  const ctx = await requireTierList(actor.userId, input.listId);
  assertManage(ctx);
  if (!ctx.list.archivedAt) throw invalid("Archive the tier list before deleting it.");
  await db.transaction(async (tx) => {
    const pictures = await tx.selectDistinct({ key: tierListItems.imageKey }).from(tierListItems).where(and(eq(tierListItems.listId, ctx.list.id), isNotNull(tierListItems.imageKey)));
    await tx.delete(tierLists).where(eq(tierLists.id, ctx.list.id));
    await enqueueStorageCleanup(tx, pictures.map((p) => p.key!), `tier list ${ctx.list.id} deleted`);
    await logActivity(tx, { studioId: ctx.access.studioId, projectId: ctx.list.projectId, actorId: actor.userId, type: "tierlist.deleted", data: { listName: ctx.list.name } });
  });
  scheduleStorageCleanup();
  announce(ctx, actor);
  return { ok: true };
}

// ── Tiers ───────────────────────────────────────────────────────────────────

async function requireTier(tx: Executor, listId: string, tierId: string, includeDeleted = false): Promise<TierRow> {
  const [tier] = await tx
    .select()
    .from(tierListTiers)
    .where(and(eq(tierListTiers.id, tierId), eq(tierListTiers.listId, listId), includeDeleted ? undefined : isNull(tierListTiers.deletedAt)));
  if (!tier) throw notFound("Tier");
  return tier;
}

async function tierCount(tx: Executor, listId: string) {
  const [row] = await tx
    .select({ n: sql<number>`count(*)`.mapWith(Number) })
    .from(tierListTiers)
    .where(and(eq(tierListTiers.listId, listId), isNull(tierListTiers.deletedAt)));
  return row?.n ?? 0;
}

export interface AddTierInput {
  listId: string;
  label?: string;
  color?: string;
  /** Exact position (the client computes it between its neighbours); omitted = at the bottom. */
  position?: number;
}

export async function addTier(actor: Actor, input: AddTierInput): Promise<TierDTO> {
  const ctx = await requireTierList(actor.userId, input.listId);
  assertEdit(ctx);
  const row = await db.transaction(async (tx) => {
    await lockList(tx, ctx.list.id);
    const existing = await liveTiers(ctx.list.id, tx);
    if (existing.length >= TIER_LIST_LIMITS.tiers) throw conflict(`A tier list can have up to ${TIER_LIST_LIMITS.tiers} tiers.`);
    const position = input.position ?? (existing.at(-1)?.position ?? 0) + POSITION_GAP;
    const [tier] = await tx
      .insert(tierListTiers)
      .values({ listId: ctx.list.id, label: input.label?.trim() ?? "", color: input.color ?? tierColorAt(existing.length), position })
      .returning();
    await touch(tx, ctx.list.id);
    return tier!;
  });
  announce(ctx, actor);
  return tierToDTO(row);
}

export interface UpdateTierInput {
  listId: string;
  tierId: string;
  label?: string;
  note?: string;
  color?: string;
  position?: number;
}

export async function updateTier(actor: Actor, input: UpdateTierInput): Promise<TierDTO> {
  const ctx = await requireTierList(actor.userId, input.listId);
  assertEdit(ctx);
  const row = await db.transaction(async (tx) => {
    const tier = await requireTier(tx, ctx.list.id, input.tierId);
    const patch: Partial<typeof tierListTiers.$inferInsert> = {};
    if (input.label !== undefined) patch.label = input.label.trim();
    if (input.note !== undefined) patch.note = input.note.trim();
    if (input.color !== undefined) patch.color = input.color.toLowerCase();
    if (input.position !== undefined) patch.position = input.position;
    if (!Object.keys(patch).length) return tier;
    const [updated] = await tx.update(tierListTiers).set(patch).where(eq(tierListTiers.id, tier.id)).returning();
    await touch(tx, ctx.list.id);
    return updated!;
  });
  announce(ctx, actor);
  return tierToDTO(row);
}

/**
 * Removes a tier; its items go back to the unranked pool (after what's there). Returns where they
 * were, so the client can undo with restoreTier.
 */
export async function deleteTier(actor: Actor, input: { listId: string; tierId: string }): Promise<{ tierId: string; moved: Placement[] }> {
  const ctx = await requireTierList(actor.userId, input.listId);
  assertEdit(ctx);
  const moved = await db.transaction(async (tx) => {
    await lockList(tx, ctx.list.id);
    const tier = await requireTier(tx, ctx.list.id, input.tierId);
    const items = await tx
      .select()
      .from(tierListItems)
      .where(and(eq(tierListItems.tierId, tier.id), isNull(tierListItems.deletedAt)))
      .orderBy(asc(tierListItems.position), asc(tierListItems.id));
    const [last] = await tx
      .select({ position: tierListItems.position })
      .from(tierListItems)
      .where(and(eq(tierListItems.listId, ctx.list.id), isNull(tierListItems.tierId), isNull(tierListItems.deletedAt)))
      .orderBy(desc(tierListItems.position))
      .limit(1);
    let position = last?.position ?? 0;
    for (const item of items) {
      position += POSITION_GAP;
      await tx.update(tierListItems).set({ tierId: null, position }).where(eq(tierListItems.id, item.id));
    }
    await tx.update(tierListTiers).set({ deletedAt: now() }).where(eq(tierListTiers.id, tier.id));
    await touch(tx, ctx.list.id);
    await purgeExpired(tx, ctx.list.id);
    return items.map((i) => ({ itemId: i.id, tierId: tier.id, position: i.position }));
  });
  scheduleStorageCleanup();
  announce(ctx, actor);
  return { tierId: input.tierId, moved };
}

/** Undo of deleteTier: brings the tier back and puts the given items back where they were (if they still exist). */
export async function restoreTier(actor: Actor, input: { listId: string; tierId: string; placements: Placement[] }): Promise<TierDTO> {
  const ctx = await requireTierList(actor.userId, input.listId);
  assertEdit(ctx);
  const row = await db.transaction(async (tx) => {
    await lockList(tx, ctx.list.id);
    const tier = await requireTier(tx, ctx.list.id, input.tierId, true).catch(() => {
      throw conflict("That tier can't be brought back any more.");
    });
    if (tier.deletedAt && (await tierCount(tx, ctx.list.id)) >= TIER_LIST_LIMITS.tiers) throw conflict(`A tier list can have up to ${TIER_LIST_LIMITS.tiers} tiers.`);
    const [restored] = await tx.update(tierListTiers).set({ deletedAt: null }).where(eq(tierListTiers.id, tier.id)).returning();
    await writePlacements(tx, ctx.list.id, input.placements.filter((p) => p.tierId === tier.id));
    await touch(tx, ctx.list.id);
    return restored!;
  });
  announce(ctx, actor);
  return tierToDTO(row);
}

// ── Items ───────────────────────────────────────────────────────────────────

/** Serialises structural changes (counts, respacing) per list. */
async function lockList(tx: Executor, listId: string) {
  await tx.select({ id: tierLists.id }).from(tierLists).where(eq(tierLists.id, listId)).for("update");
}

async function itemCount(tx: Executor, listId: string) {
  const [row] = await tx
    .select({ n: sql<number>`count(*)`.mapWith(Number) })
    .from(tierListItems)
    .where(and(eq(tierListItems.listId, listId), isNull(tierListItems.deletedAt)));
  return row?.n ?? 0;
}

/** Where new items go when nothing says otherwise: after the last one of their tier (or the pool). */
async function endPosition(tx: Executor, listId: string, tierId: string | null) {
  const [last] = await tx
    .select({ position: tierListItems.position })
    .from(tierListItems)
    .where(and(eq(tierListItems.listId, listId), tierId ? eq(tierListItems.tierId, tierId) : isNull(tierListItems.tierId), isNull(tierListItems.deletedAt)))
    .orderBy(desc(tierListItems.position))
    .limit(1);
  return last?.position ?? 0;
}

/** Writes placements after checking every item and tier belongs to the list. Unknown (deleted) items are skipped. */
async function writePlacements(tx: Executor, listId: string, placements: Placement[]) {
  if (!placements.length) return [] as string[];
  const tierIds = [...new Set(placements.map((p) => p.tierId).filter((id): id is string => Boolean(id)))];
  if (tierIds.length) {
    const found = await tx
      .select({ id: tierListTiers.id })
      .from(tierListTiers)
      .where(and(eq(tierListTiers.listId, listId), inArray(tierListTiers.id, tierIds), isNull(tierListTiers.deletedAt)));
    if (found.length !== tierIds.length) throw conflict("That tier was just removed. The list has been refreshed.");
  }
  const itemIds = [...new Set(placements.map((p) => p.itemId))];
  const live = new Set(
    (
      await tx
        .select({ id: tierListItems.id })
        .from(tierListItems)
        .where(and(eq(tierListItems.listId, listId), inArray(tierListItems.id, itemIds), isNull(tierListItems.deletedAt)))
    ).map((r) => r.id),
  );
  const written: string[] = [];
  for (const p of placements) {
    if (!live.has(p.itemId)) continue;
    await tx.update(tierListItems).set({ tierId: p.tierId, position: p.position }).where(eq(tierListItems.id, p.itemId));
    written.push(p.itemId);
  }
  return written;
}

/** Moves items (drag and drop, Move to, clearing a tier, undo/redo): exact tiers and positions. */
export async function placeItems(actor: Actor, input: { listId: string; placements: Placement[] }): Promise<{ placed: string[] }> {
  const ctx = await requireTierList(actor.userId, input.listId);
  assertEdit(ctx);
  const placed = await db.transaction(async (tx) => {
    // Same lock as deleting a tier, so an item can't be moved into a tier that's being deleted.
    await lockList(tx, ctx.list.id);
    const written = await writePlacements(tx, ctx.list.id, input.placements);
    await touch(tx, ctx.list.id);
    return written;
  });
  announce(ctx, actor);
  return { placed };
}

export interface AddTextItemsInput {
  listId: string;
  /** Null: the unranked pool. */
  tierId?: string | null;
  items: Array<{ name: string; color?: string | null; note?: string }>;
}

export async function addTextItems(actor: Actor, input: AddTextItemsInput): Promise<TierItemDTO[]> {
  const ctx = await requireTierList(actor.userId, input.listId);
  assertEdit(ctx);
  const names = input.items.map((i) => ({ ...i, name: i.name.trim() })).filter((i) => i.name);
  if (!names.length) throw invalid("Type the text for the item.");
  const rows = await db.transaction(async (tx) => {
    await lockList(tx, ctx.list.id);
    if (input.tierId) await requireTier(tx, ctx.list.id, input.tierId);
    if ((await itemCount(tx, ctx.list.id)) + names.length > TIER_LIST_LIMITS.items) throw conflict(`A tier list can hold up to ${TIER_LIST_LIMITS.items} items.`);
    const start = await endPosition(tx, ctx.list.id, input.tierId ?? null);
    const created = await tx
      .insert(tierListItems)
      .values(
        names.map((i, n) => ({
          listId: ctx.list.id,
          projectId: ctx.list.projectId,
          tierId: input.tierId ?? null,
          position: start + (n + 1) * POSITION_GAP,
          name: i.name,
          note: i.note?.trim() ?? "",
          color: i.color ?? null,
          createdById: actor.userId,
        })),
      )
      .returning();
    await touch(tx, ctx.list.id);
    return created;
  });
  announce(ctx, actor);
  return Promise.all(rows.map(itemToDTO));
}

export interface CopyItemsInput {
  /** The list they're pasted into (needs edit access). */
  listId: string;
  /** The list they were copied from (view access is enough). */
  fromListId: string;
  /** In the order they should appear. */
  itemIds: string[];
  /** Null: the unranked pool. */
  tierId?: string | null;
}

/**
 * Pastes copies of items from any tier list the caller can see (this one included) at the end of a
 * tier or the pool: caption, note, colour and picture. Within a project the copies share their
 * pictures (as duplicated lists do; a picture goes only when nothing uses it); into another project
 * each picture is copied, so every project's files stay in its own folder.
 */
export async function copyItems(actor: Actor, input: CopyItemsInput): Promise<TierItemDTO[]> {
  const source = await requireTierList(actor.userId, input.fromListId).catch(() => {
    throw new AppError("NOT_FOUND", "The tier list you copied from was deleted, or you no longer have access to it.");
  });
  const ctx = await requireTierList(actor.userId, input.listId);
  assertEdit(ctx);
  const found = await db
    .select()
    .from(tierListItems)
    .where(and(eq(tierListItems.listId, source.list.id), inArray(tierListItems.id, input.itemIds), isNull(tierListItems.deletedAt)));
  if (!found.length) throw new AppError("NOT_FOUND", "The items you copied were deleted since, so there's nothing to paste.");
  const order = new Map(input.itemIds.map((id, n) => [id, n]));
  found.sort((a, b) => order.get(a.id)! - order.get(b.id)!);

  const ownPictures = source.list.projectId === ctx.list.projectId;
  const pictureKeys = new Map<string, string>();
  const pictureFor = (key: string | null) => (key ? (ownPictures ? key : (pictureKeys.get(key) ?? null)) : null);

  let saved = false;
  try {
    if (!ownPictures) {
      const queue = [...new Set(found.map((i) => i.imageKey).filter((k): k is string => Boolean(k)))];
      const worker = async () => {
        for (let key = queue.shift(); key; key = queue.shift()) {
          const stat = await storage().stat(key);
          if (!stat?.size) continue; // A missing picture: the copy is a text item.
          const copy = tierImageKey({ studioId: ctx.access.studioId, projectId: ctx.list.projectId, listId: ctx.list.id, imageId: crypto.randomUUID() });
          pictureKeys.set(key, copy);
          await storage().put(copy, await storage().readHead(key, stat.size), "image/webp");
        }
      };
      // Let every copy settle before giving up, so the clean-up below sees all of them.
      const failed = (await Promise.allSettled(Array.from({ length: 6 }, worker))).find((r) => r.status === "rejected");
      if (failed) throw failed.reason;
    }
    const rows = await db.transaction(async (tx) => {
      await lockList(tx, ctx.list.id);
      if (input.tierId) await requireTier(tx, ctx.list.id, input.tierId);
      if ((await itemCount(tx, ctx.list.id)) + found.length > TIER_LIST_LIMITS.items) throw conflict(`A tier list can hold up to ${TIER_LIST_LIMITS.items} items.`);
      const start = await endPosition(tx, ctx.list.id, input.tierId ?? null);
      const created = await tx
        .insert(tierListItems)
        .values(
          found.map((i, n) => {
            const imageKey = pictureFor(i.imageKey);
            return {
              listId: ctx.list.id,
              projectId: ctx.list.projectId,
              tierId: input.tierId ?? null,
              position: start + (n + 1) * POSITION_GAP,
              name: i.name,
              note: i.note,
              color: i.color,
              imageKey,
              imageWidth: imageKey ? i.imageWidth : null,
              imageHeight: imageKey ? i.imageHeight : null,
              createdById: actor.userId,
            };
          }),
        )
        .returning();
      await touch(tx, ctx.list.id);
      return created;
    });
    saved = true;
    announce(ctx, actor);
    return Promise.all(rows.map(itemToDTO));
  } catch (error) {
    // Nothing was pasted: the picture copies made for it aren't needed (once saved, the copies use them).
    if (!saved) for (const key of pictureKeys.values()) await storage().delete(key).catch(() => {});
    throw error;
  }
}

/**
 * A picture uploaded to a list: a new item (in `tierId`, or the pool), or a new picture for an
 * existing item (`itemId`). Stored as WebP, at most 512 px on its longest side.
 */
export async function addImageItem(actor: Actor, input: { listId: string; buffer: Buffer; name?: string; tierId?: string | null; itemId?: string | null }): Promise<TierItemDTO> {
  const ctx = await requireTierList(actor.userId, input.listId);
  assertEdit(ctx);
  const image = await renderTierImage(input.buffer);
  const key = tierImageKey({ studioId: ctx.access.studioId, projectId: ctx.list.projectId, listId: ctx.list.id, imageId: crypto.randomUUID() });
  await storage().put(key, image.data, "image/webp");
  try {
    const row = await db.transaction(async (tx) => {
      await lockList(tx, ctx.list.id);
      if (input.itemId) {
        const [item] = await tx
          .select()
          .from(tierListItems)
          .where(and(eq(tierListItems.id, input.itemId), eq(tierListItems.listId, ctx.list.id), isNull(tierListItems.deletedAt)));
        if (!item) throw notFound("Item");
        const [updated] = await tx.update(tierListItems).set({ imageKey: key, imageWidth: image.width, imageHeight: image.height }).where(eq(tierListItems.id, item.id)).returning();
        if (item.imageKey) await enqueueStorageCleanup(tx, [item.imageKey], `tier item ${item.id} picture replaced`);
        await touch(tx, ctx.list.id);
        return updated!;
      }
      if (input.tierId) await requireTier(tx, ctx.list.id, input.tierId);
      if ((await itemCount(tx, ctx.list.id)) >= TIER_LIST_LIMITS.items) throw conflict(`A tier list can hold up to ${TIER_LIST_LIMITS.items} items.`);
      const [created] = await tx
        .insert(tierListItems)
        .values({
          listId: ctx.list.id,
          projectId: ctx.list.projectId,
          tierId: input.tierId ?? null,
          position: (await endPosition(tx, ctx.list.id, input.tierId ?? null)) + POSITION_GAP,
          name: (input.name ?? "").trim().slice(0, TIER_LIST_LIMITS.itemName),
          imageKey: key,
          imageWidth: image.width,
          imageHeight: image.height,
          createdById: actor.userId,
        })
        .returning();
      await touch(tx, ctx.list.id);
      return created!;
    });
    if (input.itemId) scheduleStorageCleanup();
    announce(ctx, actor);
    return itemToDTO(row);
  } catch (error) {
    await storage()
      .delete(key)
      .catch(() => {});
    throw error;
  }
}

export interface UpdateItemInput {
  listId: string;
  itemId: string;
  name?: string;
  note?: string;
  color?: string | null;
  /** Remove the picture (the item becomes a text item). */
  removeImage?: boolean;
}

export async function updateItem(actor: Actor, input: UpdateItemInput): Promise<TierItemDTO> {
  const ctx = await requireTierList(actor.userId, input.listId);
  assertEdit(ctx);
  const row = await db.transaction(async (tx) => {
    const [item] = await tx
      .select()
      .from(tierListItems)
      .where(and(eq(tierListItems.id, input.itemId), eq(tierListItems.listId, ctx.list.id), isNull(tierListItems.deletedAt)));
    if (!item) throw notFound("Item");
    const patch: Partial<typeof tierListItems.$inferInsert> = {};
    if (input.name !== undefined) patch.name = input.name.trim();
    if (input.note !== undefined) patch.note = input.note.trim();
    if (input.color !== undefined) patch.color = input.color ? input.color.toLowerCase() : null;
    if (input.removeImage && item.imageKey) {
      if (!(patch.name ?? item.name)) throw invalid("Give the item some text before removing its picture.");
      patch.imageKey = null;
      patch.imageWidth = null;
      patch.imageHeight = null;
      await enqueueStorageCleanup(tx, [item.imageKey], `tier item ${item.id} picture removed`);
    }
    if (!item.imageKey && patch.name === "") throw invalid("A text item needs some text.");
    if (!Object.keys(patch).length) return item;
    const [updated] = await tx.update(tierListItems).set(patch).where(eq(tierListItems.id, item.id)).returning();
    await touch(tx, ctx.list.id);
    return updated!;
  });
  if (input.removeImage) scheduleStorageCleanup();
  announce(ctx, actor);
  return itemToDTO(row);
}

/** Deletes items (they can be restored for an hour with Undo). */
export async function deleteItems(actor: Actor, input: { listId: string; itemIds: string[] }): Promise<{ deleted: string[] }> {
  const ctx = await requireTierList(actor.userId, input.listId);
  assertEdit(ctx);
  const deleted = await db.transaction(async (tx) => {
    const rows = await tx
      .update(tierListItems)
      .set({ deletedAt: now() })
      .where(and(eq(tierListItems.listId, ctx.list.id), inArray(tierListItems.id, input.itemIds), isNull(tierListItems.deletedAt)))
      .returning({ id: tierListItems.id });
    await touch(tx, ctx.list.id);
    await purgeExpired(tx, ctx.list.id);
    return rows.map((r) => r.id);
  });
  scheduleStorageCleanup();
  announce(ctx, actor);
  return { deleted };
}

/** Undo of deleteItems: brings items back where they were (their tier, if it's still there). */
export async function restoreItems(actor: Actor, input: { listId: string; itemIds: string[] }): Promise<TierItemDTO[]> {
  const ctx = await requireTierList(actor.userId, input.listId);
  assertEdit(ctx);
  const rows = await db.transaction(async (tx) => {
    await lockList(tx, ctx.list.id);
    const found = await tx
      .select()
      .from(tierListItems)
      .where(and(eq(tierListItems.listId, ctx.list.id), inArray(tierListItems.id, input.itemIds), isNotNull(tierListItems.deletedAt)));
    if (!found.length) return [];
    if ((await itemCount(tx, ctx.list.id)) + found.length > TIER_LIST_LIMITS.items) throw conflict(`A tier list can hold up to ${TIER_LIST_LIMITS.items} items.`);
    const tierIds = [...new Set(found.map((i) => i.tierId).filter((id): id is string => Boolean(id)))];
    const liveTierIds = new Set(
      tierIds.length
        ? (
            await tx
              .select({ id: tierListTiers.id })
              .from(tierListTiers)
              .where(and(inArray(tierListTiers.id, tierIds), isNull(tierListTiers.deletedAt)))
          ).map((t) => t.id)
        : [],
    );
    const restored: ItemRow[] = [];
    for (const item of found) {
      const tierId = item.tierId && liveTierIds.has(item.tierId) ? item.tierId : null;
      const [row] = await tx.update(tierListItems).set({ deletedAt: null, tierId }).where(eq(tierListItems.id, item.id)).returning();
      restored.push(row!);
    }
    await touch(tx, ctx.list.id);
    return restored;
  });
  announce(ctx, actor);
  return Promise.all(rows.map(itemToDTO));
}

/** Tiers and items deleted longer ago than the undo window go for good, with pictures nothing else uses. */
async function purgeExpired(tx: Executor, listId: string) {
  const cutoff = new Date(now().getTime() - UNDO_WINDOW_MS);
  const gone = await tx
    .delete(tierListItems)
    .where(and(eq(tierListItems.listId, listId), isNotNull(tierListItems.deletedAt), lt(tierListItems.deletedAt, cutoff)))
    .returning({ key: tierListItems.imageKey });
  await tx.delete(tierListTiers).where(and(eq(tierListTiers.listId, listId), isNotNull(tierListTiers.deletedAt), lt(tierListTiers.deletedAt, cutoff)));
  const keys = [...new Set(gone.map((g) => g.key).filter((k): k is string => Boolean(k)))];
  await enqueueStorageCleanup(tx, keys, `tier list ${listId} items purged`);
}

/** The stored picture of an item, for exporting the list as an image (same-origin bytes, so a canvas can read them). */
export async function readItemImage(actor: Actor, input: { listId: string; itemId: string }): Promise<Buffer> {
  const ctx = await requireTierList(actor.userId, input.listId);
  const [item] = await db
    .select({ key: tierListItems.imageKey })
    .from(tierListItems)
    .where(and(eq(tierListItems.id, input.itemId), eq(tierListItems.listId, ctx.list.id)));
  if (!item?.key) throw notFound("Picture");
  const stat = await storage().stat(item.key);
  if (!stat) throw notFound("Picture");
  return storage().readHead(item.key, stat.size);
}

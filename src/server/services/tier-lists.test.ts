import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { itemsIn, planPlacement } from "@/lib/tier-lists";
import { db } from "@/server/db";
import { tierListItems } from "@/server/db/schema";
import { storage } from "@/server/storage";
import { expectAppError, pngBuffer, setupStudio, type Fixture } from "@/test/helpers";
import * as projects from "./projects";
import { processStorageDeletions, settleStorageCleanup } from "./purge";
import * as tiers from "./tier-lists";

let f: Fixture;
beforeAll(async () => {
  f = await setupStudio();
});

const view = (listId: string, who = f.member) => tiers.getTierListView(who.actor, listId);

describe("tier lists", () => {
  it("anyone who works on cards makes lists from a preset; viewers and outsiders can't", async () => {
    const list = await tiers.createTierList(f.member.actor, { projectId: f.projectId, name: "Units — season 2", preset: "sf" });
    expect(list).toMatchObject({ slug: "units-season-2", editAccess: "TEAM", createdById: f.member.id, archived: false });
    const v = await view(list.id);
    expect(v.tiers.map((t) => t.label)).toEqual(["S", "A", "B", "C", "D", "F"]);
    expect(v.viewer.permissions).toEqual({ canView: true, canEdit: true, canManage: true });
    const again = await tiers.createTierList(f.manager.actor, { projectId: f.projectId, name: "Units — season 2" });
    expect(again.slug).toBe("units-season-2-2");
    expect((await view(again.id)).tiers).toHaveLength(5);
    await expectAppError(tiers.createTierList(f.viewer.actor, { projectId: f.projectId, name: "Nope" }), "FORBIDDEN");
    await expectAppError(tiers.getTierListView(f.outsider.actor, list.id), "NOT_FOUND");
    expect((await tiers.getTierListView(f.viewer.actor, list.id)).viewer.permissions).toEqual({ canView: true, canEdit: false, canManage: false });
    expect(await tiers.findTierListIdBySlug(f.viewer.actor, f.projectId, "units-season-2")).toBe(list.id);
  });

  it("team lists are edited by the team; a creator-only list by its creator and managers", async () => {
    const list = await tiers.createTierList(f.member.actor, { projectId: f.projectId, name: "Locked" });
    await tiers.addTextItems(f.member2.actor, { listId: list.id, items: [{ name: "Team edit" }] });
    await expectAppError(tiers.updateTierList(f.member2.actor, { listId: list.id, editAccess: "CREATOR" }), "FORBIDDEN");
    await tiers.updateTierList(f.member.actor, { listId: list.id, editAccess: "CREATOR" });
    await expectAppError(tiers.addTextItems(f.member2.actor, { listId: list.id, items: [{ name: "Blocked" }] }), "FORBIDDEN");
    await tiers.addTextItems(f.manager.actor, { listId: list.id, items: [{ name: "Manager edit" }] });
    expect((await view(list.id, f.member2)).viewer.permissions.canEdit).toBe(false);
    // Archived lists are read-only until restored.
    await tiers.updateTierList(f.member.actor, { listId: list.id, archived: true });
    await expectAppError(tiers.addTextItems(f.member.actor, { listId: list.id, items: [{ name: "Archived" }] }), "FORBIDDEN");
    await tiers.updateTierList(f.member.actor, { listId: list.id, archived: false });
    await tiers.addTextItems(f.member.actor, { listId: list.id, items: [{ name: "Back" }] });
  });

  it("places items exactly, and checks tiers and items belong to the list", async () => {
    const list = await tiers.createTierList(f.member.actor, { projectId: f.projectId, name: "Placement" });
    const other = await tiers.createTierList(f.member.actor, { projectId: f.projectId, name: "Other" });
    const added = await tiers.addTextItems(f.member.actor, { listId: list.id, items: [{ name: "One" }, { name: "Two" }, { name: "Three" }] });
    expect(added.map((i) => i.tierId)).toEqual([null, null, null]);
    let v = await view(list.id);
    const [s, a] = v.tiers;
    // Drop Three then One at the top of S (in that order), like a multi-select drag.
    await tiers.placeItems(f.member.actor, { listId: list.id, placements: planPlacement(v.items, [added[2]!.id, added[0]!.id], s!.id, 0) });
    v = await view(list.id);
    expect(itemsIn(v.items, s!.id).map((i) => i.name)).toEqual(["Three", "One"]);
    expect(itemsIn(v.items, null).map((i) => i.name)).toEqual(["Two"]);
    // Between them.
    await tiers.placeItems(f.member.actor, { listId: list.id, placements: planPlacement(v.items, [added[1]!.id], s!.id, 1) });
    v = await view(list.id);
    expect(itemsIn(v.items, s!.id).map((i) => i.name)).toEqual(["Three", "Two", "One"]);
    // Another list's tier is refused; another list's items are ignored.
    const ov = await view(other.id);
    await expectAppError(tiers.placeItems(f.member.actor, { listId: list.id, placements: [{ itemId: added[0]!.id, tierId: ov.tiers[0]!.id, position: 1 }] }), "CONFLICT");
    const foreign = await tiers.addTextItems(f.member.actor, { listId: other.id, items: [{ name: "Foreign" }] });
    expect((await tiers.placeItems(f.member.actor, { listId: list.id, placements: [{ itemId: foreign[0]!.id, tierId: a!.id, position: 1 }] })).placed).toEqual([]);
    expect((await view(other.id)).items[0]!.tierId).toBeNull();
    await expectAppError(tiers.placeItems(f.viewer.actor, { listId: list.id, placements: [] }), "FORBIDDEN");
  });

  it("respaces a tier when there's no room left between two items", () => {
    const items = [
      { id: "a", tierId: "t", position: 1 },
      { id: "b", tierId: "t", position: 1 + 1e-7 },
      { id: "c", tierId: null, position: 5 },
    ];
    const plan = planPlacement(items, ["c"], "t", 1);
    expect(plan.map((p) => p.itemId)).toEqual(["a", "c", "b"]);
    expect(plan.map((p) => p.position)).toEqual([1024, 2048, 3072]);
  });

  it("deleting a tier sends its items to the unranked pool, and Undo puts them back", async () => {
    const list = await tiers.createTierList(f.member.actor, { projectId: f.projectId, name: "Tier delete" });
    let v = await view(list.id);
    const b = v.tiers[2]!;
    await tiers.addTextItems(f.member.actor, { listId: list.id, items: [{ name: "Pool" }] });
    await tiers.addTextItems(f.member.actor, { listId: list.id, tierId: b.id, items: [{ name: "B1" }, { name: "B2" }] });
    const removed = await tiers.deleteTier(f.member.actor, { listId: list.id, tierId: b.id });
    expect(removed.moved).toHaveLength(2);
    v = await view(list.id);
    expect(v.tiers.map((t) => t.label)).toEqual(["S", "A", "C", "D"]);
    expect(itemsIn(v.items, null).map((i) => i.name)).toEqual(["Pool", "B1", "B2"]);
    await tiers.restoreTier(f.member.actor, { listId: list.id, tierId: b.id, placements: removed.moved });
    v = await view(list.id);
    expect(v.tiers.map((t) => t.label)).toEqual(["S", "A", "B", "C", "D"]);
    expect(itemsIn(v.items, b.id).map((i) => i.name)).toEqual(["B1", "B2"]);
    // Tiers can be renamed, recoloured and reordered.
    await tiers.updateTier(f.member.actor, { listId: list.id, tierId: b.id, label: "Bench", color: "#7FBFFF", note: "Situational", position: 0 });
    v = await view(list.id);
    expect(v.tiers[0]).toMatchObject({ label: "Bench", color: "#7fbfff", note: "Situational" });
  });

  it("deleted items can be restored", async () => {
    const list = await tiers.createTierList(f.member.actor, { projectId: f.projectId, name: "Item delete" });
    const v = await view(list.id);
    const [item] = await tiers.addTextItems(f.member.actor, { listId: list.id, tierId: v.tiers[0]!.id, items: [{ name: "Gone", note: "Too strong", color: "#7f1d1d" }] });
    expect(item).toMatchObject({ name: "Gone", note: "Too strong", color: "#7f1d1d", image: null });
    await tiers.deleteItems(f.member.actor, { listId: list.id, itemIds: [item!.id] });
    expect((await view(list.id)).items).toHaveLength(0);
    const [back] = await tiers.restoreItems(f.member.actor, { listId: list.id, itemIds: [item!.id] });
    expect(back).toMatchObject({ id: item!.id, tierId: v.tiers[0]!.id });
    await expectAppError(tiers.updateItem(f.member.actor, { listId: list.id, itemId: item!.id, name: "  " }), "VALIDATION");
  });

  it("stores pictures as WebP; duplicates share them, and a picture goes only when nothing uses it", async () => {
    const list = await tiers.createTierList(f.member.actor, { projectId: f.projectId, name: "Pictures" });
    const v = await view(list.id);
    const item = await tiers.addImageItem(f.member.actor, { listId: list.id, buffer: await pngBuffer(900, 600), name: "Dragon", tierId: v.tiers[0]!.id });
    expect(item.image).toMatchObject({ width: 512, height: 341 });
    await expectAppError(tiers.addImageItem(f.member.actor, { listId: list.id, buffer: Buffer.from("not an image at all") }), "VALIDATION");
    const [row] = await db.select().from(tierListItems).where(eq(tierListItems.id, item.id));
    const key = row!.imageKey!;
    expect(key).toMatch(new RegExp(`^studios/${f.studioId}/projects/${f.projectId}/tierlists/${list.id}/[0-9a-f-]{36}\\.webp$`));
    expect((await tiers.readItemImage(f.viewer.actor, { listId: list.id, itemId: item.id })).subarray(8, 12).toString()).toBe("WEBP");

    // An unranked copy for someone else to rank: same picture, nothing placed, notes dropped.
    const copy = await tiers.duplicateTierList(f.member2.actor, { listId: list.id, name: "Pictures (Sofia)", keepPlacements: false });
    const cv = await view(copy.id);
    expect(cv.items).toHaveLength(1);
    expect(cv.items[0]).toMatchObject({ name: "Dragon", tierId: null });
    expect(cv.list.createdById).toBe(f.member2.id);

    // Deleting the original keeps the picture the copy still uses.
    await expectAppError(tiers.deleteTierList(f.member.actor, { listId: list.id }), "VALIDATION");
    await tiers.updateTierList(f.member.actor, { listId: list.id, archived: true });
    await expectAppError(tiers.deleteTierList(f.member2.actor, { listId: list.id }), "FORBIDDEN");
    await tiers.deleteTierList(f.member.actor, { listId: list.id });
    await settleStorageCleanup();
    await processStorageDeletions();
    expect(await storage().stat(key)).not.toBeNull();
    // Replacing the copy's picture frees the shared one.
    const replaced = await tiers.addImageItem(f.member2.actor, { listId: copy.id, itemId: cv.items[0]!.id, buffer: await pngBuffer(64, 64) });
    expect(replaced.image).toMatchObject({ width: 64, height: 64 });
    await settleStorageCleanup();
    await processStorageDeletions();
    expect(await storage().stat(key)).toBeNull();
  });

  it("lists every tier list of the project with a preview", async () => {
    const list = await tiers.createTierList(f.member.actor, { projectId: f.projectId, name: "Indexed" });
    const v = await view(list.id);
    await tiers.addTextItems(f.member.actor, { listId: list.id, tierId: v.tiers[0]!.id, items: [{ name: "Top" }] });
    await tiers.addTextItems(f.member.actor, { listId: list.id, items: [{ name: "Unranked" }] });
    const index = await tiers.getTierListIndex(f.viewer.actor, f.projectId);
    expect(index.canCreate).toBe(false);
    const entry = index.lists.find((l) => l.id === list.id)!;
    expect(entry).toMatchObject({ tierCount: 5, itemCount: 2, rankedCount: 1 });
    expect(entry.preview[0]).toMatchObject({ label: "S", items: [{ name: "Top", url: null }] });
    // Newest change first.
    expect(index.lists[0]!.id).toBe(list.id);
    expect((await tiers.getTierListIndex(f.member.actor, f.projectId)).canCreate).toBe(true);
  });

  it("counts and previews only what's live, a few items per tier in order", async () => {
    const list = await tiers.createTierList(f.member.actor, { projectId: f.projectId, name: "Counted" });
    const other = await tiers.createTierList(f.member.actor, { projectId: f.projectId, name: "Other" });
    await tiers.addTextItems(f.member.actor, { listId: other.id, items: [{ name: "Elsewhere" }] });
    const v = await view(list.id);
    const [s, a] = v.tiers;
    const top = await tiers.addTextItems(f.member.actor, { listId: list.id, tierId: s!.id, items: Array.from({ length: 8 }, (_, n) => ({ name: `S${n + 1}` })) });
    await tiers.addTextItems(f.member.actor, { listId: list.id, tierId: a!.id, items: [{ name: "A1" }] });
    await tiers.deleteItems(f.member.actor, { listId: list.id, itemIds: [top[0]!.id] });
    // A's item goes to the pool with its tier: no longer ranked.
    await tiers.deleteTier(f.member.actor, { listId: list.id, tierId: a!.id });
    const index = await tiers.getTierListIndex(f.member.actor, f.projectId);
    const entry = index.lists.find((l) => l.id === list.id)!;
    expect(entry).toMatchObject({ tierCount: 4, itemCount: 8, rankedCount: 7 });
    expect(entry.preview.map((t) => t.label)).toEqual(["S", "B", "C", "D"]);
    expect(entry.preview[0]!.items.map((i) => i.name)).toEqual(["S2", "S3", "S4", "S5", "S6", "S7"]);
    expect(index.lists.find((l) => l.id === other.id)).toMatchObject({ itemCount: 1, rankedCount: 0 });
  });

  it("copies items into any list people can edit, from any list they can see, in order and at the end of a tier", async () => {
    // A locked list: member2 can look at it but not change it, and can still copy from it.
    const source = await tiers.createTierList(f.member.actor, { projectId: f.projectId, name: "Copy source" });
    await tiers.updateTierList(f.member.actor, { listId: source.id, editAccess: "CREATOR" });
    const sv = await view(source.id);
    const picture = await tiers.addImageItem(f.member.actor, { listId: source.id, buffer: await pngBuffer(200, 100), name: "Knight", tierId: sv.tiers[0]!.id });
    await tiers.updateItem(f.member.actor, { listId: source.id, itemId: picture.id, note: "Tanks everything", color: "#1e3a8a" });
    const [text, gone] = await tiers.addTextItems(f.member.actor, { listId: source.id, items: [{ name: "Archer" }, { name: "Deleted" }] });
    await tiers.deleteItems(f.member.actor, { listId: source.id, itemIds: [gone!.id] });

    const target = await tiers.createTierList(f.member2.actor, { projectId: f.projectId, name: "Copy target" });
    const tv = await view(target.id, f.member2);
    const a = tv.tiers[1]!;
    await tiers.addTextItems(f.member2.actor, { listId: target.id, tierId: a.id, items: [{ name: "Already here" }] });
    const pasted = await tiers.copyItems(f.member2.actor, { listId: target.id, fromListId: source.id, itemIds: [text!.id, picture.id, gone!.id], tierId: a.id });
    // In the order copied, deleted ones skipped, after what was already in the tier.
    expect(pasted.map((i) => i.name)).toEqual(["Archer", "Knight"]);
    expect(itemsIn((await view(target.id, f.member2)).items, a.id).map((i) => i.name)).toEqual(["Already here", "Archer", "Knight"]);
    expect(pasted[1]).toMatchObject({ note: "Tanks everything", color: "#1e3a8a", createdById: f.member2.id, image: { width: 200, height: 100 } });
    // New items: the originals stay where they are.
    expect(pasted.map((i) => i.id)).not.toContain(picture.id);
    expect((await view(source.id)).items.find((i) => i.id === picture.id)?.tierId).toBe(sv.tiers[0]!.id);
    // Same project: the copy shares the picture.
    const keys = await db.select({ id: tierListItems.id, key: tierListItems.imageKey }).from(tierListItems).where(eq(tierListItems.id, pasted[1]!.id));
    const [original] = await db.select({ key: tierListItems.imageKey }).from(tierListItems).where(eq(tierListItems.id, picture.id));
    expect(keys[0]!.key).toBe(original!.key);
    // Pasting into the same list makes duplicates in the pool.
    const again = await tiers.copyItems(f.member.actor, { listId: source.id, fromListId: source.id, itemIds: [text!.id] });
    expect(again[0]).toMatchObject({ name: "Archer", tierId: null });

    // Who may: pasting needs edit access to the target, copying needs sight of the source.
    await expectAppError(tiers.copyItems(f.viewer.actor, { listId: target.id, fromListId: source.id, itemIds: [text!.id] }), "FORBIDDEN");
    await expectAppError(tiers.copyItems(f.member2.actor, { listId: source.id, fromListId: target.id, itemIds: [pasted[0]!.id] }), "FORBIDDEN");
    await expectAppError(tiers.copyItems(f.outsider.actor, { listId: target.id, fromListId: source.id, itemIds: [text!.id] }), "NOT_FOUND");
    // A tier of another list is refused; items that are all gone say so.
    await expectAppError(tiers.copyItems(f.member2.actor, { listId: target.id, fromListId: source.id, itemIds: [text!.id], tierId: sv.tiers[0]!.id }), "NOT_FOUND");
    await expectAppError(tiers.copyItems(f.member2.actor, { listId: target.id, fromListId: source.id, itemIds: [gone!.id] }), "NOT_FOUND");
  });

  it("pasting into another project copies the pictures into that project's folder", async () => {
    const second = await projects.createProject(f.owner.actor, { studioId: f.studioId, name: `Second ${crypto.randomUUID().slice(0, 8)}`, template: "empty" });
    const source = await tiers.createTierList(f.owner.actor, { projectId: f.projectId, name: "Cross source" });
    const picture = await tiers.addImageItem(f.owner.actor, { listId: source.id, buffer: await pngBuffer(120, 120), name: "Mage" });
    const target = await tiers.createTierList(f.owner.actor, { projectId: second.id, name: "Cross target" });
    const [pasted] = await tiers.copyItems(f.owner.actor, { listId: target.id, fromListId: source.id, itemIds: [picture.id] });
    const [row] = await db.select().from(tierListItems).where(eq(tierListItems.id, pasted!.id));
    const [originalRow] = await db.select().from(tierListItems).where(eq(tierListItems.id, picture.id));
    expect(row!.projectId).toBe(second.id);
    expect(row!.imageKey).toMatch(new RegExp(`^studios/${f.studioId}/projects/${second.id}/tierlists/${target.id}/[0-9a-f-]{36}\\.webp$`));
    expect(row!.imageKey).not.toBe(originalRow!.imageKey);
    const [copyBytes, originalBytes] = await Promise.all([storage().stat(row!.imageKey!), storage().stat(originalRow!.imageKey!)]);
    expect(copyBytes?.size).toBe(originalBytes?.size);
    // A paste that can't happen (here: a tier of another list) leaves no picture copies behind.
    const folder = path.resolve(process.env.STORAGE_LOCAL_DIR!, `studios/${f.studioId}/projects/${second.id}/tierlists/${target.id}`);
    const filesBefore = fs.readdirSync(folder).sort();
    expect(filesBefore).toHaveLength(1);
    const otherTier = (await view(source.id, f.owner)).tiers[0]!;
    await expectAppError(tiers.copyItems(f.owner.actor, { listId: target.id, fromListId: source.id, itemIds: [picture.id], tierId: otherTier.id }), "NOT_FOUND");
    expect(fs.readdirSync(folder).sort()).toEqual(filesBefore);
    expect(await db.select().from(tierListItems).where(eq(tierListItems.listId, target.id))).toHaveLength(1);
  });

  it("two lists made with the same name at once get different addresses", async () => {
    const made = await Promise.all([1, 2, 3].map(() => tiers.createTierList(f.member.actor, { projectId: f.projectId, name: "Same name" })));
    expect(new Set(made.map((l) => l.slug)).size).toBe(3);
  });
});

import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { itemDeletesAt } from "@/lib/forum-archive";
import type { ItemResolution } from "@/lib/types";
import { db } from "@/server/db";
import { attachments, forumComments, forumItems, projects, storageDeletions } from "@/server/db/schema";
import { storage } from "@/server/storage";
import { expectAppError, pngBuffer, setupStudio, type Fixture } from "@/test/helpers";
import { tidyResolvedItems } from "./forum-retention";
import * as forums from "./forums";
import * as media from "./media";
import { setProjectArchived } from "./projects";
import { settleStorageCleanup } from "./purge";

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY);

let f: Fixture;
let bugs: string;
beforeAll(async () => {
  f = await setupStudio();
  bugs = (await forums.listForumsFor(f.owner.actor, f.projectId)).find((x) => x.kind === "BUGS")!.id;
});

const row = async (id: string) => (await db.select().from(forumItems).where(eq(forumItems.id, id)))[0];

/** A reported item, moved to `status` (its last activity `quietDays` ago, in the archive for `archivedDays`). */
async function item(status: "OPEN" | "IN_PROGRESS" | "FIXED" | "VERIFIED" | "CLOSED", opts: { quietDays?: number; archivedDays?: number; resolution?: ItemResolution; forumId?: string; kept?: boolean } = {}) {
  const created = await forums.createItem(f.member.actor, { forumId: opts.forumId ?? bugs, title: `${status} item` });
  if (status !== "OPEN") await forums.setItemStatus(f.manager.actor, { itemId: created.id, status, resolution: status === "CLOSED" ? (opts.resolution ?? "WONT_FIX") : undefined });
  await db
    .update(forumItems)
    .set({ lastActivityAt: daysAgo(opts.quietDays ?? opts.archivedDays ?? 0), ...(opts.archivedDays !== undefined ? { archivedAt: daysAgo(opts.archivedDays) } : {}), kept: opts.kept ?? false })
    .where(eq(forumItems.id, created.id));
  return created.id;
}

describe("archiving resolved items", () => {
  it("archives verified and closed items after two quiet weeks, and never unresolved ones", async () => {
    const verified = await item("VERIFIED", { quietDays: 14.1 });
    const closed = await item("CLOSED", { quietDays: 15 });
    const recent = await item("VERIFIED", { quietDays: 13.9 });
    const unresolved = [await item("OPEN", { quietDays: 400 }), await item("IN_PROGRESS", { quietDays: 400 }), await item("FIXED", { quietDays: 400 })];
    await tidyResolvedItems();
    expect((await row(verified))!.archivedAt).not.toBeNull();
    expect((await row(closed))!.archivedAt).not.toBeNull();
    for (const id of [recent, ...unresolved]) expect((await row(id))!.archivedAt).toBeNull();
    // Freshly archived, however long ago it was resolved: it gets its whole stay.
    const old = await item("VERIFIED", { quietDays: 1000 });
    await tidyResolvedItems();
    expect((await row(old))!.archivedAt!.getTime()).toBeGreaterThan(Date.now() - 60_000);
  });

  it("waits two weeks after the last comment, not only after it was resolved", async () => {
    const id = await item("VERIFIED", { quietDays: 30 });
    await forums.addComment(f.member.actor, { itemId: id, body: "Still fine in the new build" });
    await tidyResolvedItems();
    expect((await row(id))!.archivedAt).toBeNull();
  });
});

describe("deleting from the archive", () => {
  it("deletes after 30 days, however it was resolved, and never kept or unarchived ones", async () => {
    const gone = [
      await item("VERIFIED", { archivedDays: 30.1 }),
      await item("CLOSED", { archivedDays: 31, resolution: "WONT_FIX" }),
      await item("CLOSED", { archivedDays: 31, resolution: "DUPLICATE" }),
      await item("CLOSED", { archivedDays: 31, resolution: "NOT_A_BUG" }),
    ];
    const stays = [
      await item("VERIFIED", { archivedDays: 29.9 }),
      await item("CLOSED", { archivedDays: 29, resolution: "DUPLICATE" }),
      await item("VERIFIED", { archivedDays: 900, kept: true }),
      await item("OPEN", { quietDays: 900 }),
      // Can't normally happen; an unresolved item is never deleted whatever its archive date says.
      await item("OPEN", { archivedDays: 900 }),
    ];
    // What the pages say matches what the job does.
    for (const [ids, due] of [[gone, true], [stays.slice(0, 3), false]] as const)
      for (const id of ids) {
        const r = (await row(id))!;
        const at = itemDeletesAt({ archivedAt: r.archivedAt!.toISOString(), kept: r.kept });
        expect(at !== null && at.getTime() < Date.now()).toBe(due);
      }
    expect((await tidyResolvedItems()).deleted).toBe(gone.length);
    for (const id of gone) expect(await row(id)).toBeUndefined();
    for (const id of stays) expect(await row(id)).toBeDefined();
    expect((await tidyResolvedItems()).deleted).toBe(0);
  });

  it("takes comments and stored files with it", async () => {
    const id = await item("OPEN");
    const buffer = await pngBuffer(64, 48);
    const intent = await media.createUpload(f.member.actor, { itemId: id, filename: "bug.png", size: buffer.length, contentType: "image/png", purpose: "item" });
    const [file] = await db.select().from(attachments).where(eq(attachments.id, intent.attachmentId));
    await storage().put(file!.storageKey, buffer, "image/png");
    await media.completeUpload(f.member.actor, { attachmentId: intent.attachmentId });
    await forums.addComment(f.member.actor, { itemId: id, body: "See the picture" });
    await forums.setItemStatus(f.manager.actor, { itemId: id, status: "VERIFIED" });
    await db.update(forumItems).set({ archivedAt: daysAgo(31), lastActivityAt: daysAgo(45) }).where(eq(forumItems.id, id));
    await tidyResolvedItems();
    expect(await db.select().from(forumComments).where(eq(forumComments.itemId, id))).toHaveLength(0);
    expect(await db.select().from(attachments).where(eq(attachments.id, file!.id))).toHaveLength(0);
    await new Promise((r) => setTimeout(r, 400));
    await settleStorageCleanup();
    expect(await storage().stat(file!.storageKey)).toBeNull();
    expect((await db.select().from(storageDeletions)).filter((d) => file!.storageKey.startsWith(d.prefix))).toHaveLength(0);
  });
});

describe("restoring, reopening and keeping", () => {
  it("makes an archived item read-only until someone who works on it restores or reopens it", async () => {
    const id = await item("VERIFIED", { archivedDays: 10 });
    const seen = await forums.getItem(f.member.actor, id);
    expect(seen.permissions).toMatchObject({ canRestore: true, canEdit: false, canComment: false, canVerify: false, canUpload: false });
    await expectAppError(forums.addComment(f.member.actor, { itemId: id, body: "Hi" }), "FORBIDDEN");
    await expectAppError(forums.updateItem(f.owner.actor, { itemId: id, title: "New" }), "FORBIDDEN");
    await expectAppError(forums.setItemStatus(f.owner.actor, { itemId: id, status: "IN_PROGRESS" }), "FORBIDDEN");
    for (const change of [() => forums.restoreItem(f.viewer.actor, { itemId: id }), () => forums.keepItem(f.viewer.actor, { itemId: id, kept: true }), () => forums.setItemStatus(f.viewer.actor, { itemId: id, status: "OPEN" })])
      await expectAppError(change(), "FORBIDDEN");
    await expectAppError(forums.restoreItem(f.outsider.actor, { itemId: id }), "NOT_FOUND");

    const restored = await forums.restoreItem(f.member.actor, { itemId: id });
    expect(restored).toMatchObject({ archivedAt: null, status: "VERIFIED", permissions: { canEdit: true, canRestore: false } });
    // It isn't put straight back.
    await tidyResolvedItems();
    expect((await row(id))!.archivedAt).toBeNull();

    // Whoever reported it can still take it back; other members can't.
    const own = await item("VERIFIED", { archivedDays: 10 });
    await expectAppError(forums.deleteItem(f.member2.actor, { itemId: own }), "FORBIDDEN");
    await forums.deleteItem(f.member.actor, { itemId: own });
    expect(await row(own)).toBeUndefined();

    const again = await item("CLOSED", { archivedDays: 10 });
    expect(await forums.setItemStatus(f.manager.actor, { itemId: again, status: "OPEN" })).toMatchObject({ archivedAt: null, status: "OPEN", resolution: null });
  });

  it("gives an item its whole stay again once it's no longer kept", async () => {
    const id = await item("VERIFIED", { archivedDays: 200 });
    expect((await forums.keepItem(f.member.actor, { itemId: id, kept: true })).kept).toBe(true);
    await tidyResolvedItems();
    expect(await row(id)).toBeDefined();
    await forums.keepItem(f.member.actor, { itemId: id, kept: false });
    await tidyResolvedItems();
    expect(await row(id)).toBeDefined();
    await expectAppError(forums.keepItem(f.member.actor, { itemId: await item("VERIFIED"), kept: true }), "CONFLICT");
  });
});

describe("archived forums and projects", () => {
  it("leaves their items alone, and restarts the countdown when they're restored", async () => {
    const forum = await forums.createForum(f.manager.actor, { projectId: f.projectId, name: "Paused playtest" });
    const inForum = [await item("VERIFIED", { quietDays: 30, forumId: forum.id }), await item("VERIFIED", { archivedDays: 200, forumId: forum.id })];
    await forums.updateForum(f.manager.actor, { forumId: forum.id, archived: true });
    await tidyResolvedItems();
    expect((await row(inForum[0]!))!.archivedAt).toBeNull();
    expect(await row(inForum[1]!)).toBeDefined();
    expect((await forums.getItem(f.owner.actor, inForum[1]!)).permissions.canRestore).toBe(false);
    await forums.updateForum(f.manager.actor, { forumId: forum.id, archived: false });
    await tidyResolvedItems();
    expect(await row(inForum[1]!)).toBeDefined();

    const inProject = await item("VERIFIED", { archivedDays: 200 });
    await setProjectArchived(f.owner.actor, { projectId: f.projectId, archived: true });
    await tidyResolvedItems();
    expect(await row(inProject)).toBeDefined();
    await setProjectArchived(f.owner.actor, { projectId: f.projectId, archived: false });
    await tidyResolvedItems();
    expect(await row(inProject)).toBeDefined();
    expect((await db.select().from(projects).where(eq(projects.id, f.projectId)))[0]!.archivedAt).toBeNull();
  });
});

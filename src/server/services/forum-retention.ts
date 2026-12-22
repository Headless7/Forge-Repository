/**
 * Keeps forums tidy: archives resolved items two weeks after the last thing that happened on them,
 * and later deletes them from the archive with their comments and files. The rules (and why) are
 * in lib/forum-archive. Runs hourly; safe to run on several workers at once and to repeat.
 */
import { and, eq, inArray, isNotNull, isNull, lt, type SQL } from "drizzle-orm";
import { ITEM_ARCHIVE_AFTER_DAYS, ITEM_DELETE_AFTER_DAYS, daysBefore } from "@/lib/forum-archive";
import { now } from "../clock";
import { db, type Executor } from "../db";
import { forumItems, forums, projects } from "../db/schema";
import { Effects } from "./effects";
import { deleteItemRecords } from "./forums";
import { scheduleStorageCleanup } from "./purge";

/** Items of live forums in live projects: an archived one is frozen, so nobody could restore or keep its items. */
const inLiveForum = () =>
  inArray(
    forumItems.forumId,
    db.select({ id: forums.id }).from(forums).innerJoin(projects, eq(projects.id, forums.projectId)).where(and(isNull(forums.archivedAt), isNull(projects.archivedAt))),
  );

const resolved = () => inArray(forumItems.status, ["VERIFIED", "CLOSED"]);

function dueForDeletion(at: Date): SQL | undefined {
  return and(
    resolved(),
    eq(forumItems.kept, false),
    lt(forumItems.archivedAt, daysBefore(at, ITEM_DELETE_AFTER_DAYS)),
    inLiveForum(),
  );
}

export async function tidyResolvedItems(at: Date = now()): Promise<{ archived: number; deleted: number }> {
  const fx = new Effects();
  const archived = await db
    .update(forumItems)
    .set({ archivedAt: at })
    .where(and(resolved(), isNull(forumItems.archivedAt), lt(forumItems.lastActivityAt, daysBefore(at, ITEM_ARCHIVE_AFTER_DAYS)), inLiveForum()))
    .returning({ id: forumItems.id, projectId: forumItems.projectId });
  for (const item of archived) fx.item(item.projectId, item.id);

  // One transaction each, so a failure never holds up the rest (it's tried again next hour).
  const due = await db.select({ id: forumItems.id, projectId: forumItems.projectId }).from(forumItems).where(dueForDeletion(at)).orderBy(forumItems.archivedAt).limit(500);
  let deleted = 0;
  for (const item of due) {
    try {
      const gone = await db.transaction(async (tx) => {
        // Checked again with the row locked: it may have been restored, reopened or kept a moment ago.
        const [still] = await tx.select({ id: forumItems.id }).from(forumItems).where(and(eq(forumItems.id, item.id), dueForDeletion(at))).for("update");
        if (!still) return false;
        await deleteItemRecords(tx, item.id, "expired in the archive");
        return true;
      });
      if (!gone) continue;
      deleted += 1;
      fx.item(item.projectId, item.id);
    } catch (error) {
      console.error("[forge] deleting an expired forum item failed", item.id, error);
    }
  }
  fx.flush();
  if (deleted) scheduleStorageCleanup();
  if (archived.length || deleted) console.log(`[forge] forums: archived ${archived.length} resolved item(s), deleted ${deleted} from the archive.`);
  return { archived: archived.length, deleted };
}

/**
 * Restarts the stay of everything in the archive of a project or forum that is itself being
 * restored. The countdown was paused meanwhile, so its items get their full time again instead of
 * being deleted within the hour.
 */
export async function restartArchiveStay(tx: Executor, where: { projectId: string } | { forumId: string }) {
  const scope = "projectId" in where ? eq(forumItems.projectId, where.projectId) : eq(forumItems.forumId, where.forumId);
  await tx.update(forumItems).set({ archivedAt: now() }).where(and(scope, isNotNull(forumItems.archivedAt)));
}

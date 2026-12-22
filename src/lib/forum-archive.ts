/**
 * How long resolved forum items stay around. Shared by the hourly job that applies it
 * (server/services/forum-retention) and the pages that explain it, so they can't disagree.
 *
 * Verified and closed items are archived after two weeks without activity, then deleted for
 * good after a month in the archive. Unresolved items are never touched, and an item someone chose to
 * keep stays in the archive. Nothing happens while the project or the forum is archived.
 */
const DAY_MS = 24 * 60 * 60 * 1000;

/** Days without activity (it was resolved, commented on, edited, restored…) before a resolved item is archived. */
export const ITEM_ARCHIVE_AFTER_DAYS = 14;
/** Days in the archive before an item is deleted. */
export const ITEM_DELETE_AFTER_DAYS = 30;

export const daysBefore = (at: Date, days: number) => new Date(at.getTime() - days * DAY_MS);

/** When an item will be deleted for good; null when it isn't archived or someone chose to keep it. */
export function itemDeletesAt(item: { archivedAt: string | null; kept: boolean }): Date | null {
  if (!item.archivedAt || item.kept) return null;
  return new Date(new Date(item.archivedAt).getTime() + ITEM_DELETE_AFTER_DAYS * DAY_MS);
}

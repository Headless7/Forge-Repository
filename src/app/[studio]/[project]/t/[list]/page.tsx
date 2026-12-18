import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TierListEditor } from "@/components/tier-lists/tier-list-editor";
import { getProjectAccessBySlug } from "@/server/access";
import { actorFor, requireSession } from "@/server/auth/current";
import { findTierListIdBySlug, getTierListView } from "@/server/services/tier-lists";

type Params = Promise<{ studio: string; project: string; list: string }>;

export const metadata: Metadata = { title: "Tier list" };

/** One tier list: /studio/project/t/<slug> */
export default async function ProjectTierListPage({ params }: { params: Params }) {
  const { studio, project, list } = await params;
  const session = await requireSession();
  const access = await getProjectAccessBySlug(session.user.id, studio, project);
  if (!access) notFound();
  const actor = actorFor(session);
  const listId = await findTierListIdBySlug(actor, access.project.id, decodeURIComponent(list)).catch(() => null);
  if (!listId) notFound();
  const initial = await getTierListView(actor, listId);
  return <TierListEditor initial={initial} studioSlug={studio} projectSlug={project} />;
}

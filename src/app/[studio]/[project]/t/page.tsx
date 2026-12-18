import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TierListIndex } from "@/components/tier-lists/tier-list-index";
import { getProjectAccessBySlug } from "@/server/access";
import { actorFor, requireSession } from "@/server/auth/current";
import { getTierListIndex } from "@/server/services/tier-lists";

type Params = Promise<{ studio: string; project: string }>;

export const metadata: Metadata = { title: "Tier lists" };

/** The project's tier lists: /studio/project/t */
export default async function ProjectTierListsPage({ params }: { params: Params }) {
  const { studio, project } = await params;
  const session = await requireSession();
  const access = await getProjectAccessBySlug(session.user.id, studio, project);
  if (!access) notFound();
  const initial = await getTierListIndex(actorFor(session), access.project.id);
  return <TierListIndex initial={initial} studioSlug={studio} projectSlug={project} />;
}

import { notFound } from "next/navigation";
import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { isKnowledgePage, navigationPath } from "@/features/dashboard/sections";
import { KnowledgeScreen } from "@/features/knowledge/components/knowledge-screen";

export default async function KnowledgeSectionPage({
  params,
}: {
  params: Promise<{ locale: string; section: string }>;
}) {
  const { locale, section } = await params;

  if (!isKnowledgePage(section)) {
    notFound();
  }

  const session = await readPageSession();
  const next = `/${locale}${navigationPath(section)}`;

  return (
    <PageAccess scope="dashboard" destination="knowledge" next={next}>
      {session && typeof session !== "string" && (
        <KnowledgeScreen
          key={`${session.user.userId}:${section}`}
          section={section}
          actorId={session.user.userId}
          permissions={session.permissions}
        />
      )}
    </PageAccess>
  );
}

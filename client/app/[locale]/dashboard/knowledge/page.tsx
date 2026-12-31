import { getLocale } from "next-intl/server";
import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { getPagePermissions } from "@/features/dashboard/page-permissions";
import { navigationPath } from "@/features/dashboard/sections";
import { redirect } from "@/i18n/navigation";

export default async function KnowledgePage() {
  const session = await readPageSession();

  if (
    session &&
    typeof session !== "string" &&
    getPagePermissions("knowledge", session.permissions).canView
  ) {
    return redirect({
      href: navigationPath("documents"),
      locale: await getLocale(),
    });
  }

  return (
    <PageAccess scope="dashboard" destination="knowledge">
      {null}
    </PageAccess>
  );
}

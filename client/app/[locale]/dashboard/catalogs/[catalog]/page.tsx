import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { AgePoliciesScreen } from "@/features/catalogs/components/age-policies-screen";
import { DestinationsScreen } from "@/features/catalogs/components/destinations-screen";
import { MeetingPointsScreen } from "@/features/catalogs/components/meeting-points-screen";
import { catalogTabs } from "@/features/dashboard/permissions.generated";
import {
  accessibleCatalogs,
  catalogSlugs,
  navigationPath,
} from "@/features/dashboard/sections";
import { redirect } from "@/i18n/navigation";

const screens = {
  destinations: DestinationsScreen,
  meetingPoints: MeetingPointsScreen,
  agePolicies: AgePoliciesScreen,
};

export default async function CatalogPage({
  params,
}: {
  params: Promise<{ catalog: string }>;
}) {
  const { catalog } = await params;
  const page = catalogTabs.find((key) => catalogSlugs[key] === catalog);

  if (!page) {
    notFound();
  }

  const session = await readPageSession();
  const Screen = screens[page];

  if (session && typeof session !== "string") {
    const allowed = accessibleCatalogs(session.permissions);

    if (allowed.length && !allowed.includes(page)) {
      return redirect({
        href: navigationPath(allowed[0]),
        locale: await getLocale(),
      });
    }
  }

  return (
    <PageAccess scope="dashboard" destination="catalogs">
      {session && typeof session !== "string" && (
        <Screen
          key={session.user.userId}
          reader={{
            actorId: session.user.userId,
            roleId: session.user.roles[0].id,
          }}
          permissions={session.permissions}
        />
      )}
    </PageAccess>
  );
}

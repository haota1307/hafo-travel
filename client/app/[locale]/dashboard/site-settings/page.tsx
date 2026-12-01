import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { SiteSettingsScreen } from "@/features/site-settings/components/site-settings-screen";
import { getDefaultSiteSettings } from "@/features/site-settings/site-settings.server";

export default async function SiteSettingsPage() {
  const [session, defaultValues] = await Promise.all([
    readPageSession(),
    getDefaultSiteSettings(),
  ]);

  return (
    <PageAccess scope="dashboard" destination="site-settings">
      {session && typeof session !== "string" && (
        <SiteSettingsScreen
          key={session.user.userId}
          actorId={session.user.userId}
          permissions={session.permissions}
          defaultValues={defaultValues}
        />
      )}
    </PageAccess>
  );
}

import { getTranslations } from "next-intl/server";
import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { publicSiteConfig } from "@/features/public-site/site.config";
import { SiteSettingsScreen } from "@/features/site-settings/components/site-settings-screen";

export default async function SiteSettingsPage() {
  const [session, vi, en] = await Promise.all([
    readPageSession(),
    getTranslations({ locale: "vi", namespace: "publicSite" }),
    getTranslations({ locale: "en", namespace: "publicSite" }),
  ]);

  return (
    <PageAccess scope="dashboard" destination="site-settings">
      {session && typeof session !== "string" && (
        <SiteSettingsScreen
          key={session.user.userId}
          actorId={session.user.userId}
          initialValues={{
            name: publicSiteConfig.name,
            taglineVi: vi("footer.tagline"),
            taglineEn: en("footer.tagline"),
            phone: publicSiteConfig.phone,
            email: publicSiteConfig.email,
            address: "",
            mapUrl: "",
            zaloUrl: "",
            facebookUrl: "",
            titleVi: publicSiteConfig.title,
            titleEn: publicSiteConfig.title,
            descriptionVi: vi(publicSiteConfig.descriptionKey),
            descriptionEn: en(publicSiteConfig.descriptionKey),
          }}
        />
      )}
    </PageAccess>
  );
}

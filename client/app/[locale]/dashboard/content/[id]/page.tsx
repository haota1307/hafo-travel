import { getMessages } from "next-intl/server";
import { getPublicSiteSettings } from "@/features/site-settings/site-settings.server";
import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { WebsiteContentBuilder } from "@/features/website-content/components/website-content-builder";
import "@/features/public-site/styles/public-site.css";
import "@/features/tours/components/tour-preview.css";
import "@/features/website-content/components/website-content-editor.css";

export default async function WebsiteContentBuilderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ language?: string; mode?: string }>;
}) {
  const [{ id }, { language, mode }, session] = await Promise.all([
    params,
    searchParams,
    readPageSession(),
  ]);
  const readOnly = mode === "view";
  const canPreview =
    session &&
    typeof session !== "string" &&
    session.permissions.includes("UI:dashboard/content") &&
    session.permissions.includes("website-content.read");
  const [viMessages, enMessages, settings] = canPreview
    ? await Promise.all([
        getMessages({ locale: "vi" }),
        getMessages({ locale: "en" }),
        getPublicSiteSettings(),
      ])
    : [undefined, undefined, undefined];

  return (
    <PageAccess scope="dashboard" destination="content">
      {session && typeof session !== "string" && (
        <WebsiteContentBuilder
          key={`${session.user.userId}-${id}-${readOnly ? "view" : "edit"}`}
          id={id}
          preferredLocale={
            language === "vi" || language === "en" ? language : undefined
          }
          readOnly={readOnly}
          reader={{
            actorId: session.user.userId,
            roleId: session.user.roles[0].id,
          }}
          permissions={session.permissions}
          previewMessages={
            viMessages && enMessages
              ? {
                  vi: { publicSite: viMessages.publicSite },
                  en: { publicSite: enMessages.publicSite },
                }
              : undefined
          }
          previewSettings={settings?.values}
        />
      )}
    </PageAccess>
  );
}

import { getMessages } from "next-intl/server";
import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { TourBuilder } from "@/features/tours/components/tour-builder";
import "@/features/public-site/styles/public-site.css";
import "@/features/tours/components/tour-preview.css";

export default async function TourBuilderPage({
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
    session.permissions.includes("UI:dashboard/tours") &&
    session.permissions.includes("tour.get_all");
  const previewMessages = canPreview
    ? {
        vi: { publicSite: (await getMessages({ locale: "vi" })).publicSite },
        en: { publicSite: (await getMessages({ locale: "en" })).publicSite },
      }
    : undefined;

  return (
    <PageAccess scope="dashboard" destination="tours">
      {session && typeof session !== "string" && (
        <TourBuilder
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
          previewMessages={previewMessages}
        />
      )}
    </PageAccess>
  );
}

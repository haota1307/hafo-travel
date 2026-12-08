import { getLocale } from "next-intl/server";
import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { InquiriesScreen } from "@/features/inquiries/components/inquiries-screen";
import { getPublicTours } from "@/features/tours/tours.server";

export default async function InquiriesPage() {
  const session = await readPageSession();
  const canRead =
    session &&
    typeof session !== "string" &&
    session.permissions.includes("UI:dashboard/inquiries") &&
    session.permissions.includes("inquiry.get_all");
  const tours = canRead
    ? await getPublicTours(await getLocale()).catch(() => [])
    : [];
  const retreats = tours.map(({ slug, title, publicPath }) => ({
    slug,
    title: title.join(" "),
    publicPath,
  }));

  return (
    <PageAccess scope="dashboard" destination="inquiries">
      {session && typeof session !== "string" && (
        <InquiriesScreen
          key={session.user.userId}
          reader={{
            actorId: session.user.userId,
            roleId: session.user.roles[0].id,
          }}
          permissions={session.permissions}
          retreats={retreats}
        />
      )}
    </PageAccess>
  );
}

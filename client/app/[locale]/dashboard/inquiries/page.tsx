import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { InquiriesScreen } from "@/features/inquiries/components/inquiries-screen";
import { getPublicTourLabels } from "@/features/tours/tours.server";

export default async function InquiriesPage() {
  const session = await readPageSession();
  const canRead =
    session &&
    typeof session !== "string" &&
    session.permissions.includes("UI:dashboard/inquiries") &&
    session.permissions.includes("inquiry.get_all");
  const retreatNames = canRead
    ? await getPublicTourLabels(await getLocale())
    : {};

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
          retreatNames={retreatNames}
        />
      )}
    </PageAccess>
  );
}
import { getLocale } from "next-intl/server";

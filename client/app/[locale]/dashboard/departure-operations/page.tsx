import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { DepartureOperationsScreen } from "@/features/departure-operations/components/departure-operations-screen";
import { DepartureOperationLinkFiltersSchema } from "@/features/departure-operations/departure-operations.schema";

export default async function DepartureOperationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [session, params] = await Promise.all([
    readPageSession(),
    searchParams,
  ]);
  const initialFilters =
    DepartureOperationLinkFiltersSchema.safeParse(params).data;

  return (
    <PageAccess scope="dashboard" destination="departure-operations">
      {session && typeof session !== "string" && (
        <DepartureOperationsScreen
          key={JSON.stringify([session.user.userId, initialFilters])}
          reader={{
            actorId: session.user.userId,
            roleId: session.user.roles[0].id,
          }}
          permissions={session.permissions}
          initialFilters={initialFilters}
        />
      )}
    </PageAccess>
  );
}

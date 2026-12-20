import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { PaymentsScreen } from "./payments-screen";

export async function PaymentPage({
  destination,
}: {
  destination: "payments" | "transactions";
}) {
  const session = await readPageSession();

  return (
    <PageAccess scope="dashboard" destination={destination}>
      {session && typeof session !== "string" && (
        <PaymentsScreen
          kind={destination === "transactions" ? "transactions" : "requests"}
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

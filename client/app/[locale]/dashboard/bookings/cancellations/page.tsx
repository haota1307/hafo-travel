import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { BookingsScreen } from "@/features/bookings/components/bookings-screen";

export default async function BookingCancellationsPage() {
  const session = await readPageSession();

  return (
    <PageAccess scope="dashboard" destination="bookings">
      {session && typeof session !== "string" && (
        <BookingsScreen
          cancellations
          actorName={session.user.fullName}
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

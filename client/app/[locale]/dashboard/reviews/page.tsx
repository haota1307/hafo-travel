import { readPageSession } from "@/features/auth/auth.server";
import { PageAccess } from "@/features/auth/components/page-access";
import { ReviewsScreen } from "@/features/reviews/components/reviews-screen";

export default async function ReviewsPage() {
  const session = await readPageSession();

  return (
    <PageAccess scope="dashboard" destination="reviews">
      {session && typeof session !== "string" && (
        <ReviewsScreen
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

"use client";

import { useGetAccount } from "@/features/users/account-queries";
import { internalAccountQueries } from "@/features/users/users.queries";
import { Link } from "@/i18n/navigation";

export type CreatorAccess = {
  actorId: string;
  actorName?: string;
  canRead: boolean;
  canOpen: boolean;
};

export function BookingCreator({
  userId,
  access,
}: {
  userId: string;
  access: CreatorAccess;
}) {
  const ownName = userId === access.actorId ? access.actorName : undefined;
  const account = useGetAccount(
    access.actorId,
    access.canRead && !ownName ? userId : undefined,
    internalAccountQueries,
  );
  const name = ownName || account.data?.fullName;

  if (!name || !access.canRead || !access.canOpen) {
    return name || "—";
  }

  return (
    <Link
      className="hover:text-table-action focus-visible:text-table-action"
      href={`/dashboard/users?record=${encodeURIComponent(userId)}`}
    >
      {name}
    </Link>
  );
}

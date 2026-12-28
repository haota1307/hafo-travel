"use client";

import { useGetAccount } from "@/features/users/account-queries";
import { internalAccountQueries } from "@/features/users/users.queries";
import { Link } from "@/i18n/navigation";
import { customerAccountQueries } from "@/features/customers/customers.queries";

export type CreatorAccess = {
  actorId: string;
  actorName?: string;
  canRead: boolean;
  canOpen: boolean;
  canReadCustomer?: boolean;
};

export function BookingCreator({
  userId,
  access,
  customer = false,
  fallback = "—",
}: {
  userId: string;
  access: CreatorAccess;
  customer?: boolean;
  fallback?: string;
}) {
  const canRead = customer ? access.canReadCustomer : access.canRead;
  const ownName = userId === access.actorId ? access.actorName : undefined;
  const account = useGetAccount(
    access.actorId,
    canRead && !ownName ? userId : undefined,
    customer ? customerAccountQueries : internalAccountQueries,
  );
  const name = ownName || (canRead ? account.data?.fullName : undefined);

  if (!name || !canRead || (!customer && !access.canOpen)) {
    return name || fallback;
  }

  return (
    <Link
      className="hover:text-table-action focus-visible:text-table-action"
      href={`/dashboard/${customer ? "customers" : "users"}?record=${encodeURIComponent(userId)}`}
    >
      {name}
    </Link>
  );
}

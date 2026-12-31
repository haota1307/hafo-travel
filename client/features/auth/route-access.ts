import { isBookingPath } from "@/features/customer-bookings/booking-selection";
import { CustomerBookingDetailSchema } from "@/features/customer-bookings/customer-bookings.schema";
import {
  accessibleCatalogs,
  accessibleDestinations,
  canViewBookingCancellations,
  dashboardPath,
  knowledgePages,
  navigationPath,
} from "@/features/dashboard/sections";

export function signedInPath(
  permissions: string[],
  locale: string,
  next?: string,
) {
  const destinations = accessibleDestinations(permissions);
  const paths = destinations.map((page) => dashboardPath(page));

  paths.push(...accessibleCatalogs(permissions).map(navigationPath));

  if (destinations.includes("knowledge")) {
    paths.push(...knowledgePages.map(navigationPath));
  }

  if (canViewBookingCancellations(permissions)) {
    paths.push(navigationPath("booking-cancellations"));
  }

  if (next?.startsWith(`/${locale}/`)) {
    const target = new URL(next, "https://local.invalid");
    const path = target.pathname.slice(locale.length + 1);
    const bookingId = /^\/account\/bookings\/([^/]+)$/.exec(path)?.[1];

    if (
      target.pathname.startsWith(`/${locale}/`) &&
      (paths.includes(path) ||
        isBookingPath(path) ||
        CustomerBookingDetailSchema.shape.id.safeParse(bookingId).success)
    ) {
      return path + target.search;
    }
  }

  return paths[0] ?? "/";
}

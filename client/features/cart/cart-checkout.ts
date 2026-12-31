import type { BookingSelection } from "@/features/customer-bookings/booking-selection";
import {
  getGuestCounts,
  guestCountFields,
} from "@/features/departures/departure-selection";
import type { PublicDepartureQuote } from "./cart.schema";
import { checkPrice } from "./guest-cart";

export function cartBookingTarget(item: PublicDepartureQuote, guest: boolean) {
  return {
    pathname: item.publicPath + "/book",
    query: {
      departureId: item.departureId,
      ...getGuestCounts(item),
      ...(guest ? { cart: "1" } : {}),
    },
  };
}

export function resumeCartSelection(
  selection: BookingSelection,
  item: PublicDepartureQuote,
  live: PublicDepartureQuote,
  duplicates: string[],
) {
  if (
    duplicates.includes(selection.departureId) ||
    selection.departureId !== item.departureId ||
    guestCountFields.some((field) => item[field] !== selection[field]) ||
    checkPrice(item, live) !== "saved"
  ) {
    return "review";
  }

  return "ready";
}

import { z } from "zod";
import type { CustomerBookingCreation } from "./customer-bookings.schema";
import {
  getDepartureTotal,
  GuestCountsSchema,
  readGuestCount,
  type GuestCounts,
} from "@/features/departures/departure-selection";
import {
  TourDepartureSchema,
  type TourDeparture,
} from "@/features/departures/departures.schema";

export const MAX_ONLINE_GUESTS = 10;

const BookingSelectionSchema = z
  .object({
    departureId: TourDepartureSchema.shape.id,
    ...GuestCountsSchema.shape,
  })
  .refine((counts) => getBookingGuestCount(counts) <= MAX_ONLINE_GUESTS);

export type BookingSelection = z.infer<typeof BookingSelectionSchema>;

const bookingDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Ho_Chi_Minh",
  dateStyle: "short",
});

export function todayInVietnam() {
  return bookingDate.format(new Date());
}

export function isBookingPath(path: string) {
  return /^\/retreats\/[a-z0-9]+(?:-[a-z0-9]+)*-[1-9]\d{0,9}\/book$/.test(path);
}

export function getBookingGuestCount({
  adultCount,
  childCount,
  infantCount,
}: GuestCounts) {
  return adultCount + childCount + infantCount;
}

export function readBookingSelection(
  params: Record<string, string | string[] | undefined>,
) {
  return BookingSelectionSchema.safeParse({
    departureId: params.departureId,
    adultCount: readGuestCount(params.adultCount),
    childCount: readGuestCount(params.childCount),
    infantCount: readGuestCount(params.infantCount),
  }).data;
}

export function isBookingCapacityIssue(issue?: string) {
  return issue === "soldOut" || issue === "notEnoughSeats";
}

export function getBookingQuote(
  departure: TourDeparture,
  counts: GuestCounts,
  today: string,
) {
  if (getBookingGuestCount(counts) > MAX_ONLINE_GUESTS) {
    return { issue: "largeGroup" } as const;
  }
  if (departure.departureDate === today) {
    return { issue: "sameDay" } as const;
  }
  if (departure.departureDate < today) {
    return { issue: "unavailableDeparture" } as const;
  }
  if (departure.remainingSeats === 0) {
    return { issue: "soldOut" } as const;
  }
  if (departure.remainingSeats === undefined) {
    return { issue: "seatAvailabilityUnknown" } as const;
  }
  if (getBookingGuestCount(counts) > departure.remainingSeats) {
    return { issue: "notEnoughSeats" } as const;
  }

  const total = getDepartureTotal(departure, counts);

  if (total === undefined) {
    return { issue: "priceOnRequest" } as const;
  }

  return { total } as const;
}

export function getCheckoutSelection(
  departures: TourDeparture[],
  selection: BookingSelection | undefined,
  result: CustomerBookingCreation | undefined,
  unavailable: boolean,
) {
  if (!selection) {
    return { issue: "invalidSelection" } as const;
  }

  const original = departures.find(({ id }) => id === selection.departureId);

  if (!original) {
    return { issue: "unavailableDeparture" } as const;
  }

  const change = result && "quote" in result ? result.quote : undefined;
  const departure = change
    ? { ...original, ...change, priceVnd: change.adultPriceVnd }
    : original;
  const quote = getBookingQuote(departure, selection, todayInVietnam());
  const issue =
    quote.issue ?? (unavailable ? "unavailableDeparture" : undefined);

  return { departure, issue, total: quote.total } as const;
}

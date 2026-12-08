import { z } from "zod";
import { TourDepartureSchema, type TourDeparture } from "./departures.schema";

export const GUEST_COUNT_LIMIT = 0x7fffffff;
export const MIN_ADULT_COUNT = 1;

const guestCountSchema = z.int().min(0).max(GUEST_COUNT_LIMIT);

export const guestCountFields = [
  "adultCount",
  "childCount",
  "infantCount",
] as const;

const guestCounts = {
  adultCount: guestCountSchema,
  childCount: guestCountSchema,
  infantCount: guestCountSchema,
};

const departureIdentity = {
  departureId: TourDepartureSchema.shape.id,
  departureDate: TourDepartureSchema.shape.departureDate,
};

export const GuestCountsSchema = z.object({
  ...guestCounts,
  adultCount: guestCountSchema.min(MIN_ADULT_COUNT),
});

export const DepartureChoiceSchema =
  GuestCountsSchema.extend(departureIdentity);

export const DepartureSnapshotSchema = z
  .object({
    ...guestCounts,
    ...departureIdentity,
    departureCode: z.string().min(1),
  })
  .refine(
    ({ adultCount, childCount, infantCount }) =>
      adultCount + childCount + infantCount > 0,
  );

export type GuestCounts = z.infer<typeof GuestCountsSchema>;

export function getGuestCounts(counts: Partial<GuestCounts>) {
  return {
    adultCount: counts.adultCount ?? 0,
    childCount: counts.childCount ?? 0,
    infantCount: counts.infantCount ?? 0,
  };
}

export function readGuestCount(value: string | string[] | undefined) {
  if (typeof value !== "string" || !/^\d{1,10}$/.test(value)) {
    return undefined;
  }

  return guestCountSchema.safeParse(Number(value)).data;
}

export function getDepartureTotal(
  departure: TourDeparture,
  counts: GuestCounts,
) {
  const { priceVnd, childPriceVnd, infantPriceVnd } = departure;
  const { adultCount, childCount, infantCount } = counts;

  if (
    (childCount > 0 && childPriceVnd === undefined) ||
    (infantCount > 0 && infantPriceVnd === undefined)
  ) {
    return undefined;
  }

  return (
    BigInt(adultCount) * BigInt(priceVnd) +
    BigInt(childCount) * BigInt(childPriceVnd ?? 0) +
    BigInt(infantCount) * BigInt(infantPriceVnd ?? 0)
  );
}

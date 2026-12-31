import { z } from "zod";
import { GuestCountsSchema } from "@/features/departures/departure-selection";
import { TourDepartureSchema } from "@/features/departures/departures.schema";

const trip = TourDepartureSchema.shape;

export const PublicDepartureQuoteSchema = GuestCountsSchema.extend({
  slug: z.string().min(1),
  title: z.string(),
  publicPath: z.string().regex(/^\/retreats\/[a-z0-9-]+-[1-9]\d*$/),
  departureId: trip.id,
  departureCode: z.string(),
  departureDate: z.union([trip.departureDate, z.literal("")]),
  remainingSeats: trip.remainingSeats,
  priceVnd: trip.priceVnd.optional(),
  childPriceVnd: trip.childPriceVnd,
  infantPriceVnd: trip.infantPriceVnd,
  totalVnd: z.int().nonnegative().optional(),
  issue: z
    .enum([
      "adultRequired",
      "largeGroup",
      "sameDay",
      "unavailableDeparture",
      "soldOut",
      "seatAvailabilityUnknown",
      "notEnoughSeats",
      "priceOnRequest",
    ])
    .optional(),
});

export type PublicDepartureQuote = z.infer<typeof PublicDepartureQuoteSchema>;

export const CartItemSchema = PublicDepartureQuoteSchema.extend({
  departureDate: trip.departureDate,
  departureCode: trip.code,
  priceVnd: trip.priceVnd,
  totalVnd: z.int().nonnegative(),
  issue: z.undefined().optional(),
});

export const CartSchema = z.object({ items: z.array(CartItemSchema) });

export const CartConfirmationSchema = z.object({
  status: z.enum(["saved", "unavailable", "changed"]),
  quote: PublicDepartureQuoteSchema,
});

export const CartChoiceSchema = PublicDepartureQuoteSchema.omit({
  title: true,
  publicPath: true,
  remainingSeats: true,
  issue: true,
  departureCode: true,
}).required({ priceVnd: true, totalVnd: true });

export const CartMergeSchema = z.object({
  results: z.array(
    z.object({
      status: z.enum(["saved", "duplicate", "changed", "unavailable"]),
      quote: PublicDepartureQuoteSchema.optional(),
    }),
  ),
});

export type CartMerge = z.infer<typeof CartMergeSchema>;

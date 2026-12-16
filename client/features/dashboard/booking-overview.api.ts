import { z } from "zod";
import http from "@/lib/http";

const bookingOverviewSchema = z.object({
  orders: z.array(
    z.object({
      id: z.string(),
      tourId: z.string(),
      departureId: z.string(),
      createdAt: z.iso.datetime().transform(Date.parse),
      status: z.enum(["pending", "confirmed", "cancelled"]),
      guestCount: z.number().int().nonnegative(),
    }),
  ),
  tours: z.array(
    z.object({ id: z.string(), title: z.string(), image: z.string() }),
  ),
});

export async function readBookingOverview(
  locale: string,
  from: string,
  to: string,
  signal: AbortSignal,
) {
  const { payload } = await http.getAuthenticated(
    `/booking-overview?${new URLSearchParams({ locale, from, to })}`,
    { signal },
  );
  const result = bookingOverviewSchema.parse(payload);

  return {
    orders: result.orders,
    tours: result.tours.map((tour) => ({
      ...tour,
      title: { vi: tour.title, en: tour.title },
    })),
  };
}

const bookingOccupancySchema = z.object({
  departures: z.array(
    z.object({
      id: z.string(),
      departureDate: z.iso.date(),
      capacity: z.number().int().positive(),
      confirmedSeats: z.number().int().nonnegative(),
    }),
  ),
});

export async function readBookingOccupancy(
  locale: string,
  from: string,
  to: string,
  signal: AbortSignal,
) {
  const { payload } = await http.getAuthenticated(
    `/booking-overview/occupancy?${new URLSearchParams({ locale, from, to })}`,
    { signal },
  );
  const result = bookingOccupancySchema.parse(payload);

  return {
    departures: result.departures.map((departure) => ({
      ...departure,
      departAt: Date.parse(`${departure.departureDate}T00:00:00+07:00`),
    })),
  };
}

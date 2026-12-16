"use client";

import { useQuery } from "@tanstack/react-query";
import type { BookingReader } from "@/features/bookings/bookings.queries";
import type { DepartureReader } from "@/features/departures/departures.queries";
import {
  readBookingOccupancy,
  readBookingOverview,
} from "./booking-overview.api";
import type { OverviewPeriods } from "./overview-period";

export function useBookingOverview(
  reader: BookingReader | null,
  locale: string,
  periods: OverviewPeriods,
) {
  const from = new Date(
    Math.min(periods.current.start, periods.previous.start),
  ).toISOString();
  const to = new Date(
    Math.max(periods.current.end, periods.previous.end),
  ).toISOString();

  return useQuery({
    queryKey: ["overview", "bookings", reader, locale, from, to],
    queryFn: ({ signal }) => readBookingOverview(locale, from, to, signal),
    enabled: Boolean(reader),
    retry: false,
    staleTime: 0,
  });
}

export function useBookingOccupancy(
  reader: BookingReader | null,
  departureReader: DepartureReader | null,
  locale: string,
  periods: OverviewPeriods,
) {
  const from = new Date(
    Math.min(periods.current.start, periods.previous.start),
  ).toISOString();
  const to = new Date(
    Math.max(periods.current.end, periods.previous.end),
  ).toISOString();

  return useQuery({
    queryKey: [
      "overview",
      "occupancy",
      reader,
      departureReader,
      locale,
      from,
      to,
    ],
    queryFn: ({ signal }) => readBookingOccupancy(locale, from, to, signal),
    enabled: Boolean(reader && departureReader),
    retry: false,
    staleTime: 0,
  });
}

"use client";
import type { ColumnFiltersState } from "@tanstack/react-table";
import type { DateRangeFilterValue } from "@/components/shared/data-table/date-range-filter";
import { bookingFiltersSchema, type BookingFilters } from "../bookings.schema";

export function readBookingFilters(
  params: Pick<URLSearchParams, "get">,
  canReadPayments: boolean,
) {
  const filters: BookingFilters = {};

  for (const key of Object.keys(
    bookingFiltersSchema.shape,
  ) as (keyof typeof bookingFiltersSchema.shape)[]) {
    if (
      (key === "paymentStatus" || key === "refundStatus") &&
      !canReadPayments
    ) {
      continue;
    }

    const parsed = bookingFiltersSchema.shape[key].safeParse(
      params.get(key) ?? undefined,
    );

    if (parsed.success && parsed.data) {
      Object.assign(filters, { [key]: parsed.data });
    }
  }

  return filters;
}

export function bookingColumnFilters(filters: BookingFilters) {
  const createdRange =
    filters.createdFrom || filters.createdTo
      ? { from: filters.createdFrom ?? "", to: filters.createdTo ?? "" }
      : undefined;
  const departureRange =
    filters.departureFrom || filters.departureTo
      ? { from: filters.departureFrom ?? "", to: filters.departureTo ?? "" }
      : undefined;
  const columnFilters: ColumnFiltersState = [];

  if (filters.tourId) {
    columnFilters.push({ id: "tourTitle", value: [filters.tourId] });
  }
  if (filters.status) {
    columnFilters.push({ id: "status", value: [filters.status] });
  }
  if (filters.paymentStatus) {
    columnFilters.push({ id: "paymentStatus", value: [filters.paymentStatus] });
  }
  if (filters.refundStatus) {
    columnFilters.push({ id: "refundStatus", value: [filters.refundStatus] });
  }
  if (filters.customerRequest) {
    columnFilters.push({
      id: "customerRequest",
      value: [filters.customerRequest],
    });
  }
  if (createdRange) {
    columnFilters.push({ id: "createdAt", value: createdRange });
  }
  if (departureRange) {
    columnFilters.push({ id: "departureDate", value: departureRange });
  }

  return { columnFilters, createdRange, departureRange };
}

export function bookingFilterParams(next: ColumnFiltersState) {
  function first(id: string) {
    const value = next.find((filter) => filter.id === id)?.value;

    return Array.isArray(value) && typeof value[0] === "string"
      ? value[0]
      : undefined;
  }

  const created = next.find(({ id }) => id === "createdAt")?.value as
    DateRangeFilterValue | undefined;
  const departure = next.find(({ id }) => id === "departureDate")?.value as
    DateRangeFilterValue | undefined;

  return {
    tourId: first("tourTitle"),
    status: first("status"),
    paymentStatus: first("paymentStatus"),
    refundStatus: first("refundStatus"),
    customerRequest: first("customerRequest"),
    departureId: undefined,
    createdFrom: created?.from,
    createdTo: created?.to,
    departureFrom: departure?.from,
    departureTo: departure?.to,
  };
}

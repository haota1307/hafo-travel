import type { useTranslations } from "next-intl";
import { getRetreats } from "@/features/public-site/data/retreats";
import type { PublicContentReader } from "@/features/public-site/data/localized-content";
import { vndFormatOptions } from "@/lib/utils";
import {
  bookings,
  contentPages,
  departures,
  guests,
  staff,
  tourSamples,
  transactions,
} from "./fixtures";
import type { SampleSection } from "./sections";

export type Labels = ReturnType<typeof useTranslations<"dashboard">>;

export type Column =
  | "tour"
  | "owner"
  | "date"
  | "location"
  | "duration"
  | "capacity"
  | "price"
  | "guests"
  | "amount"
  | "booking"
  | "method"
  | "language"
  | "path"
  | "guest"
  | "email"
  | "followUp";

export type DashboardRecord = {
  id: string;
  title: string;
  subtitle?: string;
  image?: string;
  status?: string;
  values: Partial<Record<Column, string>>;
  links?: Partial<Record<Column, { section: SampleSection; id: string }>>;
  message?: string;
  note?: string;
};

export type DashboardData = Record<SampleSection, DashboardRecord[]>;

export const listColumns: Record<SampleSection, Column[]> = {
  bookings: ["tour", "date", "guests", "amount"],
  payments: ["booking", "guest", "method", "amount"],
  content: ["path", "language", "owner"],
};

export type SampleChanges = {
  publication?: Record<string, string>;
};

export function formatDate(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value + "T12:00:00Z"));
}

export function buildRecords(
  t: Labels,
  publicT: PublicContentReader,
  locale: string,
  changes: SampleChanges,
): DashboardData {
  const money = new Intl.NumberFormat(locale, vndFormatOptions);
  const catalog = getRetreats(publicT);
  const owner = (id: string) =>
    staff.find((person) => person.id === id)?.name ?? t("unassigned");
  const nameOf = (slug: string) =>
    catalog.find((item) => item.slug === slug)?.title.join(" ") ?? slug;
  const departureOf = (id: string) =>
    departures.find((item) => item.id === id)!;
  const bookingOf = (id: string) => bookings.find((item) => item.id === id)!;
  const total = (booking: (typeof bookings)[number]) =>
    money.format(departureOf(booking.departure).price * booking.seats);

  return {
    bookings: bookings.map((item) => {
      const departure = departureOf(item.departure);
      const slug = tourSamples[departure.tour].slug;

      return {
        id: item.id,
        title: item.id,
        subtitle: guests[item.guest][0],
        status: item.status,
        values: {
          tour: nameOf(slug),
          date: formatDate(departure.date, locale),
          guests: String(item.seats),
          amount: total(item),
        },
      };
    }),
    payments: transactions.map((item) => {
      const booking = bookingOf(item.booking);

      return {
        id: item.id,
        title: item.id,
        status: item.status,
        values: {
          booking: booking.id,
          guest: guests[booking.guest][0],
          method: t(`methods.${item.method}`),
          amount: total(booking),
        },
        links: { booking: { section: "bookings", id: booking.id } },
      };
    }),
    content: contentPages.map((item) => ({
      id: item.id,
      title: t(`pages.${item.id}`),
      status: changes.publication?.[item.id] ?? item.status,
      values: {
        path: item.path,
        language: "VI / EN",
        owner: owner(item.owner),
      },
    })),
  };
}

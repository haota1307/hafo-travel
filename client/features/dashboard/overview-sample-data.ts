import {
  getVietnamDate,
  getVietnamMonthStart,
  overviewDayMs,
} from "./overview-period";

import type {
  OverviewDeparture,
  OverviewInquiry,
  OverviewOrder,
  OverviewOrderStatus,
  OverviewSampleData,
  OverviewTransaction,
} from "./overview-data";

const tours = [
  {
    id: "sample-ha-giang",
    title: { vi: "Khám phá Hà Giang", en: "Explore Ha Giang" },
    image: "/public-site/images/ha-giang-01.webp",
  },
  {
    id: "sample-da-lat",
    title: { vi: "Nghỉ dưỡng Đà Lạt", en: "Da Lat Escape" },
    image: "/public-site/images/da-lat-01.webp",
  },
  {
    id: "sample-hoi-an",
    title: { vi: "Trải nghiệm Hội An", en: "Experience Hoi An" },
    image: "/public-site/images/hoi-an-01.webp",
  },
  {
    id: "sample-ninh-binh",
    title: { vi: "Khám phá Ninh Bình", en: "Explore Ninh Binh" },
    image: "/public-site/images/ninh-binh-01.webp",
  },
  {
    id: "sample-ha-long",
    title: { vi: "Hành trình Hạ Long", en: "Ha Long Journey" },
    image: "/public-site/images/ha-long-01.webp",
  },
  {
    id: "sample-phu-quoc",
    title: { vi: "Nghỉ dưỡng Phú Quốc", en: "Phu Quoc Escape" },
    image: "/public-site/images/phu-quoc-01.webp",
  },
] satisfies OverviewSampleData["tours"];

const minute = 60 * 1000;
const prices = [
  4_450_000, 3_650_000, 3_100_000, 2_350_000, 4_100_000, 5_200_000,
];
const inquiryStatuses = [
  "new",
  "working",
  "closed",
  "closed",
  "closed",
] as const;

function seededSample(
  day: number,
  index: number,
  field: number,
  limit: number,
) {
  const seed =
    Math.imul(day, 1_661_501) ^ Math.imul(index + 1, 1_232_471) ^ field;
  const hash = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b);

  return ((hash ^ (hash >>> 16)) >>> 0) % limit;
}

export function getOverviewSampleData(today: number): OverviewSampleData {
  const orders: OverviewOrder[] = [];
  const departures = new Map<string, OverviewDeparture>();
  const confirmedSeats = new Map<string, number>();
  const transactions: OverviewTransaction[] = [];
  const inquiries: OverviewInquiry[] = [];
  const customers: OverviewSampleData["customers"] = [];
  const end = today + overviewDayMs;
  const historyStart = getVietnamMonthStart(today, -23);

  function departureFor(tourId: string, departAt: number) {
    const id = `${tourId}-${departAt}`;
    const existing = departures.get(id);

    if (existing) {
      return existing;
    }

    const departure = {
      id,
      tourId,
      departAt,
      capacity:
        12 + seededSample(departAt / overviewDayMs, tourId.length, 19, 4) * 4,
    };

    departures.set(id, departure);

    return departure;
  }

  for (let start = historyStart; start < end; start += overviewDayMs) {
    const date = getVietnamDate(start);
    const calendarDay = start / overviewDayMs;
    const weekday = date.getUTCDay();
    const weekend = weekday === 0 || weekday === 6;
    const month = date.getUTCMonth();
    const peakSeason = month >= 4 && month <= 7;
    const orderCount =
      2 +
      seededSample(calendarDay, 0, 17, 5) +
      (weekend ? 2 : 0) +
      (peakSeason ? 2 : 0);

    for (const [index, tour] of tours.entries()) {
      if (weekday === (index + 4) % 7) {
        departureFor(tour.id, start);
      }
    }

    for (let index = 0; index < orderCount; index++) {
      const createdAt =
        start +
        (6 * 60 + seededSample(calendarDay, index, 45, 18 * 60)) * minute;

      const tourIndex = seededSample(calendarDay, index, 37, tours.length);
      const tour = tours[tourIndex];
      const scheduledWeekday = (tourIndex + 4) % 7;
      const earliestLeadDays = 4 + seededSample(calendarDay, index, 51, 16);
      const daysToDeparture =
        earliestLeadDays +
        ((scheduledWeekday - weekday - (earliestLeadDays % 7) + 14) % 7);
      const departAt = start + daysToDeparture * overviewDayMs;
      const departure = departureFor(tour.id, departAt);
      const guestCount = 1 + seededSample(calendarDay, index, 55, 5);
      const bookedSeats = confirmedSeats.get(departure.id) ?? 0;
      const outcome = seededSample(calendarDay, index, 134, 10);
      const status: OverviewOrderStatus =
        outcome < 2
          ? "cancelled"
          : outcome < 4 || bookedSeats + guestCount > departure.capacity
            ? "pending"
            : "confirmed";
      const order = {
        id: `sample-order-${start}-${index}`,
        tourId: tour.id,
        departureId: departure.id,
        createdAt,
        status,
        guestCount,
      };

      orders.push(order);

      if (status === "confirmed") {
        confirmedSeats.set(departure.id, bookedSeats + guestCount);
      }

      const paymentAt =
        createdAt + seededSample(calendarDay, index, 68, 4) * overviewDayMs;
      const amount = prices[tourIndex] * guestCount;

      if (paymentAt < end) {
        transactions.push({
          orderId: order.id,
          occurredAt: paymentAt,
          amount,
          kind: "payment",
          status: status === "pending" ? "pending" : "successful",
        });

        const refundAt =
          paymentAt +
          (1 + seededSample(calendarDay, index, 41, 9)) * overviewDayMs;

        if (status === "cancelled" && refundAt < end) {
          transactions.push({
            orderId: order.id,
            occurredAt: refundAt,
            amount,
            kind: "refund",
            status: "successful",
          });
        }
      }
    }

    const inquiryCount =
      2 + seededSample(calendarDay, 0, 267, orderCount) + (weekend ? 2 : 0);
    const customerCount = seededSample(calendarDay, 0, 272, orderCount + 1);

    for (let index = 0; index < inquiryCount; index++) {
      const createdAt =
        start + seededSample(calendarDay, index, 91, 1440) * minute;

      const tour =
        tours[seededSample(calendarDay, index, 147, tours.length + 1)];

      inquiries.push({
        tourId: tour?.id,
        createdAt,
        status:
          inquiryStatuses[
            seededSample(calendarDay, index, 83, inquiryStatuses.length)
          ],
      });
    }

    for (let index = 0; index < customerCount; index++) {
      const createdAt =
        start + seededSample(calendarDay, index, 27, 1440) * minute;

      customers.push({ createdAt });
    }
  }

  return {
    orders,
    departures: [...departures.values()],
    tours,
    transactions,
    inquiries,
    customers,
  };
}

import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { BookingSelectionScreen } =
  await import("../features/customer-bookings/components/booking-selection-screen.tsx");

test("booking details prefill editable required contact fields and show the three steps in both languages", () => {
  const departure = {
    id: "fd5bfd26-b331-4b5b-a396-b969e3fd65da",
    departureDate: "2099-01-12",
    priceVnd: 7_200_000,
    remainingSeats: 7,
  };
  const props = {
    tour: {
      slug: "mountain-tour",
      publicPath: "/retreats/mountain-tour-12",
      page: { title: "Mountain tour" },
      departures: [departure],
    },
    selection: {
      departureId: departure.id,
      adultCount: 1,
      childCount: 0,
      infantCount: 0,
    },
    booker: {
      userId: "customer-a",
      fullName: "Test Customer",
      email: "customer@example.test",
      phoneNumber: "0901234567",
    },
  };

  for (const [locale, steps] of [
    ["en", ["Choose a departure", "Booking details", "Payment"]],
    ["vi", ["Chọn chuyến", "Thông tin đặt tour", "Thanh toán"]],
  ]) {
    const html = renderOverview(BookingSelectionScreen, props, { locale });
    const progress = html.match(/<ol[^>]*>.*?<\/ol>/)?.[0];

    for (const [index, step] of steps.entries()) {
      assert.ok(progress?.includes(`${index + 1}. ${step}`));
    }

    for (const field of ["name", "email", "phoneNumber"]) {
      const input = html.match(
        new RegExp(`<input[^>]+name="${field}"[^>]*>`),
      )?.[0];

      assert.match(input ?? "", /\brequired=""/);
      assert.doesNotMatch(input, /\s(?:disabled|readonly)=""/i);
    }

    for (const value of [
      props.booker.fullName,
      props.booker.email,
      props.booker.phoneNumber,
    ]) {
      assert.ok(html.includes(`value="${value}"`));
    }

    assert.match(html, /<textarea[^>]+name="note"/);
    assert.match(html, /type="submit"/);
  }
});

test("checkout links to the matching held booking even when no seats remain", () => {
  const departureId = "fd5bfd26-b331-4b5b-a396-b969e3fd65da";
  const bookingId = "77347c6b-6729-44f0-8546-a5a24110b6a9";
  const otherId = "c0afbfa9-ccfd-4ebc-8517-3d6b83dc86ba";
  const departureDate = "2099-01-12";
  const userId = "customer-a";
  const queryClient = new QueryClient();

  queryClient.setQueryData(["customer-bookings", userId, "en"], {
    items: [
      { id: otherId, departureId: otherId, departureDate, status: "pending" },
      {
        id: bookingId,
        code: "DT-012",
        departureId,
        departureDate,
        status: "pending",
      },
    ],
  });

  const html = renderOverview(
    BookingSelectionScreen,
    {
      tour: {
        slug: "mountain-tour",
        publicPath: "/retreats/mountain-tour-12",
        page: { title: "Mountain tour" },
        departures: [
          {
            id: departureId,
            departureDate,
            priceVnd: 7_200_000,
            remainingSeats: 0,
          },
        ],
      },
      selection: { departureId, adultCount: 1, childCount: 0, infantCount: 0 },
      booker: {
        userId,
        fullName: "Test Customer",
        email: "customer@example.test",
      },
    },
    { locale: "en", queryClient },
  );

  assert.ok(html.includes(`/account/bookings/${bookingId}`));
  assert.ok(!html.includes(`/account/bookings/${otherId}`));
  assert.doesNotMatch(html, /type="submit"/);
});

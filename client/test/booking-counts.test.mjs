import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { BookingEditForm } =
  await import("../features/bookings/components/booking-edit-form.tsx");
const booking = {
  id: "booking",
  departureId: "trip",
  departureCode: "KH-001",
  tourTitle: "Tour",
  name: "Booking contact",
  email: "booking@example.com",
  note: "Call later",
  totalVnd: 21500000,
  status: "confirmed",
  departureDate: "2030-12-20",
  holdExpiresAt: "2029-12-02T03:00:00Z",
  adultCount: 2,
  childCount: 1,
  infantCount: 0,
  adultPriceVnd: 7900000,
  childPriceVnd: 5900000,
  discountVnd: 500000,
  surchargeVnd: 300000,
  passengers: [{ name: "An", ageGroup: "adult" }],
};

test("editing uses one prefilled form with saved prices and a pending hold only", () => {
  for (const [locale, total] of [
    ["vi", "21.500.000"],
    ["en", "21,500,000"],
  ]) {
    const reader = { actorId: "staff", roleId: "role" };
    const queryClient = new QueryClient();
    queryClient.setQueryData(
      ["booking-count-options", reader, locale, booking.id],
      {
        id: "trip",
        code: "KH-001",
        tourTitle: "Tour",
        departureDate: booking.departureDate,
        priceVnd: 9000000,
        capacity: 10,
        remainingSeats: 0,
      },
    );
    const render = (status) =>
      renderOverview(
        BookingEditForm,
        {
          booking: { ...booking, status },
          reader,
          locale,
          canUpdate: true,
          canChangeDeparture: false,
          pending: false,
        },
        { locale, queryClient },
      );
    const html = render("confirmed");

    assert.equal(html.match(/<form\b/g)?.length, 1);
    assert.ok(html.includes(total));
    assert.match(html, /KH-001/);
    assert.ok(html.includes('value="Booking contact"'));
    assert.ok(html.includes('value="booking@example.com"'));
    assert.ok(html.includes("Call later"));
    assert.ok(html.includes('name="adultCount"'));
    assert.doesNotMatch(
      html,
      /type="time"|booking-counts-reason|name="customerUserId"/,
    );

    const pending = render("pending");
    assert.match(pending, /type="time"/);
    assert.match(pending, /step="1"/);
    assert.match(pending, /value="10:00:00"/);
  }
});

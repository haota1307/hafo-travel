import assert from "node:assert/strict";
import { test } from "node:test";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { BookingStatusBadge } =
  await import("../features/bookings/components/booking-sheet.tsx");
const { BookingForm } =
  await import("../features/bookings/components/booking-form.tsx");
const now = Date.parse("2029-12-19T13:00:00Z");
const booking = {
  id: "booking-1",
  status: "pending",
  departureDate: "2029-12-20",
  holdExpiresAt: "2029-12-19T15:00:00Z",
};

test("the booking form only shows the hold deadline message under invalid inputs", () => {
  const props = { departures: [], pending: false };
  const html = renderOverview(BookingForm, props, { locale: "vi" });
  const invalid = renderOverview(
    BookingForm,
    { ...props, holdRejected: true },
    { locale: "vi" },
  );

  assert.doesNotMatch(html, /Mặc định 24 giờ|booking-hold-date-error/);
  assert.match(
    invalid,
    /id="booking-hold-date-error"[^>]*>Chọn hạn trong tương lai/,
  );
  assert.equal(invalid.split("Chọn hạn trong tương lai").length, 2);
});

test("pending badges only show the status across the two-hour threshold", () => {
  for (const locale of ["vi", "en"]) {
    const props = {
      status: "pending",
      holdExpiresAt: booking.holdExpiresAt,
      now,
    };
    const normal = renderOverview(BookingStatusBadge, props, { locale });
    const urgent = renderOverview(
      BookingStatusBadge,
      { ...props, now: now + 60000 },
      { locale },
    );

    assert.match(
      normal,
      locale === "vi" ? /Chờ thanh toán/ : /Awaiting payment/,
    );
    assert.doesNotMatch(normal, /remaining|Còn/);
    assert.equal(urgent, normal);
  }
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { BookingConfirmation } =
  await import("../features/bookings/components/booking-confirmation.tsx");
const booking = {
  id: "booking-1",
  status: "pending",
  departureDate: "2030-01-12",
  holdExpiresAt: "2030-01-01T12:00:00Z",
};
const props = {
  booking,
  reader: { actorId: "staff", roleId: "role" },
  locale: "vi",
  canConfirm: true,
  now: Date.parse("2030-01-01T11:00:00Z"),
};

test("Vietnamese and English dashboards expose confirmation and its note only for permitted unexpired bookings", () => {
  for (const [locale, label] of [
    ["vi", "Xác nhận đơn"],
    ["en", "Confirm booking"],
  ]) {
    assert.ok(
      renderOverview(
        BookingConfirmation,
        { ...props, locale },
        { locale },
      ).includes(label),
    );

    for (const overrides of [
      { canConfirm: false },
      { now: Date.parse(booking.holdExpiresAt) },
      { booking: { ...booking, status: "confirmed" } },
      { booking: { ...booking, departureDate: "2029-12-31" } },
    ]) {
      assert.ok(
        !renderOverview(
          BookingConfirmation,
          { ...props, ...overrides, locale },
          { locale },
        ).includes(label),
      );
    }
  }
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { BookingCancellation } =
  await import("../features/bookings/components/booking-cancellation.tsx");
const { BookingForm } =
  await import("../features/bookings/components/booking-form.tsx");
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
  canCancel: true,
  now: Date.parse("2030-01-01T11:00:00Z"),
};

test("cancellation requires permission and an active booking, while cancelled details are read-only", () => {
  for (const [locale, cancel, reason, rebook] of [
    ["vi", "Hủy đơn", "Lý do hủy", "Tạo đơn từ đơn cũ"],
    ["en", "Cancel booking", "Cancellation reason", "Create from this booking"],
  ]) {
    const render = (overrides = {}) =>
      renderOverview(
        BookingCancellation,
        { ...props, locale, ...overrides },
        { locale },
      );
    const active = render();

    assert.ok(active.includes(cancel));
    assert.ok(active.includes(reason));
    assert.ok(!active.includes(rebook));

    for (const overrides of [
      { canCancel: false },
      { now: Date.parse(booking.holdExpiresAt) },
      { booking: { ...booking, departureDate: "2029-12-31" } },
    ]) {
      assert.ok(!render(overrides).includes(cancel));
    }

    assert.ok(
      render({
        booking: { ...booking, status: "confirmed" },
        now: Date.parse("2030-01-12T16:59:59Z"),
      }).includes(cancel),
    );
    assert.ok(
      !render({
        booking: { ...booking, status: "confirmed" },
        now: Date.parse("2030-01-12T17:00:00Z"),
      }).includes(cancel),
    );

    const cancelled = {
      ...booking,
      status: "cancelled",
      cancellationReason: "customer_requested",
      cancellationNote: "By phone",
    };
    const detail = render({ booking: cancelled });

    assert.ok(!detail.includes(rebook));
    assert.doesNotMatch(detail, /<button|<form/);
    assert.ok(detail.includes("By phone"));
    assert.ok(
      detail.includes(
        locale === "vi"
          ? "Khách yêu cầu hủy"
          : "Customer requested cancellation",
      ),
    );
  }
});

test("staff see the amount already paid and the refund warning before cancelling", () => {
  for (const locale of ["vi", "en"]) {
    const render = (paidVnd) =>
      renderOverview(
        BookingCancellation,
        {
          ...props,
          locale,
          booking: { ...booking, status: "confirmed", paidVnd },
        },
        { locale },
      );

    assert.match(
      render(3_000_000),
      locale === "vi"
        ? /Đã thanh toán.*3\.000\.000.*không tự hoàn tiền.*Hủy đơn/s
        : /Amount paid.*3,000,000.*No refund will be issued automatically.*Cancel booking/s,
    );
    assert.doesNotMatch(render(0), /không tự hoàn tiền|No refund/);
  }
});

test("rebooking shows the selected trip and recalculates the group total using current departure prices in both languages", () => {
  for (const locale of ["vi", "en"]) {
    const html = renderOverview(
      BookingForm,
      {
        departures: [
          {
            id: "trip-1",
            code: "KH-001",
            tourTitle: "Mountain tour",
            tourSlug: "mountain-tour",
            departureDate: "2030-01-12",
            remainingSeats: 10,
            capacity: 10,
            priceVnd: 8000000,
            childPriceVnd: 0,
            infantPriceVnd: 0,
            guestAgeRules: { childMinAge: 2, adultMinAge: 12 },
          },
        ],
        canConfirm: true,
        initialValues: {
          name: "Nguyễn An",
          email: "an@example.com",
          phoneNumber: "0901234567",
          departureId: "trip-1",
          adultCount: 2,
          childCount: 1,
          infantCount: 1,
          note: "Afternoon call",
        },
        pending: false,
        onSave: () => {},
        onClose: () => {},
      },
      { locale },
    );

    for (const value of [
      "KH-001",
      "Mountain tour",
      locale === "vi" ? "16.000.000" : "16,000,000",
    ]) {
      assert.ok(html.includes(value), value);
    }
  }
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { BookingForm } =
  await import("../features/bookings/components/booking-form.tsx");
const departure = {
  id: "trip",
  code: "KH-001",
  tourTitle: "Tour",
  tourSlug: "tour",
  departureDate: "2030-12-20",
  priceVnd: 7900000,
  childPriceVnd: 5900000,
  infantPriceVnd: 0,
  remainingSeats: 10,
  capacity: 10,
};
const props = {
  departures: [departure],
  canConfirm: false,
  pending: false,
  initialValues: {
    departureId: "trip",
    adultCount: 2,
    childCount: 1,
    infantCount: 0,
  },
  onSave() {},
  onClose() {},
};

test("booking creation shows the amount for each guest group without the cost panel", () => {
  for (const [locale, label, adult, child, total] of [
    ["vi", "Thành tiền (VNĐ)", "15.800.000", "5.900.000", "21.700.000"],
    ["en", "Amount (VND)", "15,800,000", "5,900,000", "21,700,000"],
  ]) {
    const html = renderOverview(BookingForm, props, { locale });
    const amounts = [...html.matchAll(/<output[^>]*>(.*?)<\/output>/g)];

    assert.equal(html.split(label).length - 1, 4);
    assert.deepEqual(
      amounts.map((match) => match[1]),
      [adult, child, "0", "3", total],
    );
    assert.doesNotMatch(
      html,
      /Chi phí|Booking costs|discountReason|surchargeReason/,
    );
  }
});

test("amounts stay blank before selecting a trip", () => {
  const html = renderOverview(
    BookingForm,
    { ...props, initialValues: {} },
    { locale: "vi" },
  );
  const outputs = [...html.matchAll(/<output[^>]*>(.*?)<\/output>/g)];

  assert.deepEqual(
    outputs.map((match) => match[1]),
    ["", "", "", "1", ""],
  );
});

const { BookingPriceAdjustment } =
  await import("../features/bookings/components/booking-price-adjustment.tsx");

test("price editing is visible only for permitted active bookings through the departure day in both locales", () => {
  const booking = {
    id: "booking",
    departureDate: "2030-12-20",
    status: "confirmed",
    holdExpiresAt: "2029-12-02T03:00:00Z",
    adultCount: 2,
    childCount: 1,
    infantCount: 0,
    adultPriceVnd: 7900000,
    childPriceVnd: 5900000,
    discountVnd: 500000,
    surchargeVnd: 300000,
  };
  const props = {
    booking,
    reader: { actorId: "staff", roleId: "role" },
    locale: "vi",
    canAdjustPrice: true,
    onClose() {},
    onPendingChange() {},
    now: Date.parse("2030-12-20T16:59:59Z"),
  };

  for (const [locale, label, total] of [
    ["vi", "Lưu", "21.500.000"],
    ["en", "Save", "21,500,000"],
  ]) {
    const html = renderOverview(
      BookingPriceAdjustment,
      { ...props, locale },
      { locale },
    );
    assert.ok(html.includes(label));
    assert.doesNotMatch(html, /<h3|<form[^>]*\bborder\b|grid-cols-2/);
    assert.match(html, /type="button"/);
    assert.match(html, /type="submit"/);
    assert.ok(html.includes(total));

    for (const departureOperationStatus of ["departed", "completed"]) {
      const after = {
        ...props,
        locale,
        booking: { ...booking, departureOperationStatus },
        now: Date.parse("2030-12-22T17:00:00Z"),
      };
      assert.ok(
        renderOverview(BookingPriceAdjustment, after, { locale }).includes(
          label,
        ),
      );
      assert.equal(
        renderOverview(
          BookingPriceAdjustment,
          { ...after, canAdjustPrice: false },
          { locale },
        ),
        "",
      );
    }

    for (const overrides of [
      { canAdjustPrice: false },
      { now: Date.parse("2030-12-20T17:00:00Z") },
      { booking: { ...booking, status: "cancelled" } },
      { booking: { ...booking, status: "pending" } },
    ]) {
      assert.equal(
        renderOverview(
          BookingPriceAdjustment,
          { ...props, ...overrides, locale },
          { locale },
        ),
        "",
      );
    }
  }
});

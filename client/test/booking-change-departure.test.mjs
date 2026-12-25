import assert from "node:assert/strict";
import { test } from "node:test";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { BookingForm } =
  await import("../features/bookings/components/booking-form.tsx");
const { BookingCustomerRequestPanel } =
  await import("../features/bookings/components/booking-customer-request.tsx");

const booking = {
  id: "booking",
  tourId: "tour",
  departureId: "source",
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
  totalVnd: 21500000,
  passengers: [],
};

const target = {
  id: "target",
  tourId: "tour",
  code: "KH-002",
  tourTitle: "Tour",
  departureDate: "2030-12-21",
  priceVnd: 9000000,
  childPriceVnd: 5900000,
  remainingSeats: 5,
  capacity: 10,
};

const props = {
  booking,
  canChangeDeparture: true,
  pending: false,
  departures: [target],
  initialValues: {
    departureId: target.id,
    adultCount: 2,
    childCount: 1,
    infantCount: 0,
  },
};

test("the edit form previews the selected trip price and preserved adjustments in both locales", () => {
  for (const [locale, label, total, difference] of [
    ["vi", "Lý do đổi chuyến", "23.700.000", "2.200.000"],
    ["en", "Reason for changing departure", "23,700,000", "2,200,000"],
  ]) {
    const html = renderOverview(BookingForm, props, { locale });

    assert.ok(html.includes("KH-002"));
    assert.ok(html.includes(label), label);
    assert.ok(html.includes(total));
    assert.ok(html.includes(difference));
    assert.match(html, /<textarea[^>]*id="booking-counts-reason"[^>]*required/);
    assert.equal(html.match(/<form\b/g)?.length, 1);
  }
});

test("replacement preview uses retained funds and restricts the additional discount", () => {
  const render = (canAdjustPrice) =>
    renderOverview(
      BookingForm,
      {
        ...props,
        canAdjustPrice,
        booking: {
          ...booking,
          departureOperationStatus: "cancelled",
          retainedVnd: 5000000,
        },
      },
      { locale: "vi" },
    );

  assert.match(render(true), /Giảm giá hỗ trợ/);
  assert.match(render(true), /18.700.000/);
  assert.doesNotMatch(render(false), /Giảm giá hỗ trợ/);
});

test("changing tours checks the destination age rules while rescheduling keeps the saved rules", () => {
  const source = {
    ...booking,
    guestAgeRules: { childMinAge: 2, adultMinAge: 12 },
    passengers: [{ name: "An", ageGroup: "adult", dateOfBirth: "2017-01-01" }],
  };
  const render = (tourId) =>
    renderOverview(
      BookingForm,
      {
        ...props,
        booking: source,
        departures: [
          {
            ...target,
            tourId,
            guestAgeRules: { childMinAge: 3, adultMinAge: 14 },
          },
        ],
      },
      { locale: "vi" },
    );

  assert.match(render("other"), /Nhóm tuổi hành khách/);
  assert.doesNotMatch(render("tour"), /Nhóm tuổi hành khách/);
});

test("pending move previews the shortened Vietnam hold cutoff in both locales", () => {
  for (const locale of ["vi", "en"]) {
    const html = renderOverview(
      BookingForm,
      {
        ...props,
        departures: [{ ...target, departureDate: "2029-12-02" }],
        booking: { ...booking, status: "pending" },
        initialValues: {
          ...props.initialValues,
          holdExpiresAt: "2029-12-02T10:00:00",
        },
      },
      { locale },
    );

    assert.ok(html.includes("01/12/2029"));
    assert.match(html, /value="23:59:00"/);
  }
});

test("staff can review the agreed quote and need departure-change permission to decide", () => {
  const request = {
    id: "request",
    type: "departure_change",
    status: "pending",
    expiresOn: "2030-12-20",
    proposedDepartureDate: "2030-12-21",
    proposedTotalVnd: 11_000_000,
    priceDifferenceVnd: 1_000_000,
  };
  const render = (canChangeDeparture, canCancel, preserved = false) =>
    renderOverview(
      BookingCustomerRequestPanel,
      {
        bookingId: booking.id,
        request: { ...request, preserved },
        reader: { actorId: "staff", roleId: "role" },
        locale: "en",
        canChangeDeparture,
        canCancel,
      },
      { locale: "en" },
    );
  const view = render(false, true);
  const review = render(true, false);

  assert.match(view, /Estimated price difference/);
  assert.match(view, /11,000,000/);
  assert.doesNotMatch(
    view,
    /Review request|Approve departure change|Decline request/,
  );
  assert.match(review, /Expires on/);
  assert.doesNotMatch(render(true, false, true), /Expires on/);
  assert.match(review, /Review request/);
  assert.doesNotMatch(
    review,
    /<textarea|Approve departure change|Decline request/,
  );
});

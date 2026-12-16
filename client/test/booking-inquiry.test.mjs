import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { InquiryBookings } =
  await import("../features/inquiries/components/inquiry-bookings.tsx");
const { BookingInquiryLink } =
  await import("../features/bookings/components/booking-inquiry-link.tsx");
const { BookingForm } =
  await import("../features/bookings/components/booking-form.tsx");
const reader = { actorId: "staff", roleId: "sales" };
const inquiry = {
  id: "source",
  name: "Nguy\u1ec5n An",
  email: "an@example.com",
  status: "closed",
  createdAt: "2030-01-01T00:00:00Z",
};

for (const locale of ["vi", "en"]) {
  test(`inquiry shows all related booking codes including cancelled bookings and creation according to permissions (${locale})`, () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(
      ["inquiry-bookings", reader, locale, inquiry.id, 1],
      {
        items: [
          { id: "one", code: "DT-001", status: "pending" },
          { id: "two", code: "DT-002", status: "cancelled" },
        ],
        total: 2,
      },
    );
    const props = {
      inquiry,
      reader,
      permissions: [
        "UI:dashboard/bookings",
        "booking.get_all",
        "booking.create",
        "tour.get_all",
        "departure.get_all",
      ],
    };
    const html = renderOverview(InquiryBookings, props, {
      locale,
      queryClient,
    });

    assert.match(html, /DT-001/);
    assert.match(html, /DT-002/);
    assert.match(html, /bookings\?record=one/);
    assert.match(html, /bookings\?record=two/);
    assert.ok(
      html.includes(
        locale === "vi"
          ? "T\u1ea1o \u0111\u01a1n \u0111\u1eb7t tour"
          : "Create booking",
      ),
    );
    assert.equal(
      renderOverview(
        InquiryBookings,
        { ...props, permissions: [] },
        { locale, queryClient },
      ),
      "",
    );
    const readOnly = renderOverview(
      InquiryBookings,
      { ...props, permissions: ["UI:dashboard/bookings", "booking.get_all"] },
      { locale, queryClient },
    );

    assert.ok(
      !readOnly.includes(
        locale === "vi"
          ? "T\u1ea1o \u0111\u01a1n \u0111\u1eb7t tour"
          : "Create booking",
      ),
    );
  });

  test(`booking links back to the source inquiry only with read access (${locale})`, () => {
    assert.match(
      renderOverview(
        BookingInquiryLink,
        { inquiryId: "source", allowed: true },
        { locale },
      ),
      /inquiries\?record=source/,
    );
    assert.equal(
      renderOverview(
        BookingInquiryLink,
        { inquiryId: "source", allowed: false },
        { locale },
      ),
      "",
    );
  });

  test(`booking form selects the trip and counts supplied by the inquiry (${locale})`, () => {
    const html = renderOverview(
      BookingForm,
      {
        departures: [
          {
            id: "trip",
            code: "KH-001",
            tourTitle: "Mountain tour",
            departureDate: "2030-01-12",
            capacity: 10,
            remainingSeats: 10,
            priceVnd: 7900000,
          },
        ],
        pending: false,
        onSave() {},
        onClose() {},
        initialValues: {
          inquiryId: "source",
          name: inquiry.name,
          email: inquiry.email,
          phoneNumber: "0901234567",
          departureId: "trip",
          adultCount: 2,
          childCount: 0,
          infantCount: 0,
        },
      },
      { locale },
    );

    assert.match(html, /name="departureId" value="trip"/);
    assert.match(html, /name="adultCount" value="2"/);
    assert.match(html, /KH-001/);
    assert.match(html, /Mountain tour/);
  });
}

import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { BookingHistory } =
  await import("../features/bookings/components/booking-history.tsx");
const { usersQueryKeys } = await import("../features/users/users.queries.ts");
const reader = { actorId: "staff", roleId: "sales" };

test("history shows readable old and new contact values, staff and system actors in both locales", () => {
  for (const [locale, title, system, before, after] of [
    ["vi", "Cập nhật liên hệ", "Hệ thống", "Giá trị cũ", "Giá trị mới"],
    ["en", "Contact updated", "System", "Previous value", "New value"],
  ]) {
    const queryClient = new QueryClient();
    queryClient.setQueryData(
      ["booking-history", reader, locale, "booking"],
      [
        {
          id: "1",
          action: "contact_updated",
          actorUserId: "staff-123",
          createdAt: "2029-12-01T03:00:00Z",
          beforeJson: JSON.stringify({ name: "Old contact" }),
          afterJson: JSON.stringify({ name: "New contact" }),
        },
        {
          id: "2",
          action: "expired",
          actorUserId: "system",
          createdAt: "2029-12-02T03:00:00Z",
          beforeJson: JSON.stringify({ status: "pending" }),
          afterJson: JSON.stringify({
            status: "cancelled",
            cancellationReason: "hold_expired",
          }),
        },
      ],
    );
    queryClient.setQueryData(
      usersQueryKeys.detail(reader.actorId, "staff-123"),
      {
        fullName: "Mai Anh",
      },
    );
    const props = { id: "booking", reader, locale };
    const restricted = renderOverview(BookingHistory, props, {
      locale,
      queryClient,
    });
    assert.doesNotMatch(restricted, /Mai Anh|staff-123/);
    assert.ok(restricted.includes(system));

    const html = renderOverview(
      BookingHistory,
      {
        ...props,
        creatorAccess: {
          actorId: reader.actorId,
          canRead: true,
          canOpen: true,
        },
      },
      { locale, queryClient },
    );

    for (const value of [
      title,
      "Mai Anh",
      system,
      before,
      after,
      "Old contact",
      "New contact",
      "/dashboard/users?record=staff-123",
      "10:00 01/12/2029",
    ]) {
      assert.ok(html.includes(value), value);
    }

    assert.ok(!html.includes("&quot;name&quot;"));
    assert.ok(!html.includes("hold_expired"));
    assert.ok(!html.includes("<button"));
  }
});

test("history renders creation, passenger, fare, hold, confirmation, cancellation and trip changes without raw snapshots", () => {
  for (const locale of ["vi", "en"]) {
    const queryClient = new QueryClient();
    const actions = [
      "created",
      "passengers_updated",
      "price_adjusted",
      "counts_updated",
      "hold_extended",
      "confirmed",
      "cancelled",
      "departure_changed",
    ];
    const snapshots = [
      [
        undefined,
        {
          code: "DT-001",
          adultPriceVnd: 7900000,
          infantPriceVnd: 0,
          guestAgeRules: { childMinAge: 2, adultMinAge: 12 },
        },
      ],
      [
        { passengers: [] },
        {
          passengers: [
            {
              name: "Passenger A",
              ageGroup: "adult",
              gender: "female",
              dateOfBirth: "2000-01-01",
            },
          ],
        },
      ],
      [
        { discountVnd: 0 },
        { discountVnd: 500000, discountReason: "Group discount" },
      ],
      [{ adultCount: 2 }, { adultCount: 3, reason: "Extra guest" }],
      [
        { holdExpiresAt: "2029-12-02T03:00:00Z" },
        { holdExpiresAt: "2029-12-03T03:00:00Z" },
      ],
      [
        { status: "pending" },
        { status: "confirmed", confirmationNote: "Agreed by phone" },
      ],
      [
        { status: "confirmed" },
        {
          status: "cancelled",
          cancellationReason: "customer_requested",
          cancellationNote: "Customer called",
        },
      ],
      [
        {
          departureCode: "LC-001",
          departureDate: "2030-01-12",
          note: "Unchanged private note",
        },
        {
          departureCode: "LC-002",
          departureDate: "2030-01-15",
          reason: "New travel dates",
          note: "Unchanged private note",
        },
      ],
    ];
    queryClient.setQueryData(
      ["booking-history", reader, locale, "cancelled-booking"],
      actions.map((action, index) => ({
        id: String(index),
        action,
        actorUserId: "operator",
        createdAt: "2029-12-01T03:00:00Z",
        beforeJson: snapshots[index][0]
          ? JSON.stringify(snapshots[index][0])
          : undefined,
        afterJson: JSON.stringify(snapshots[index][1]),
      })),
    );
    const html = renderOverview(
      BookingHistory,
      { id: "cancelled-booking", reader, locale },
      { locale, queryClient },
    );

    for (const value of [
      "DT-001",
      "Passenger A",
      "01/01/2000",
      "Group discount",
      "Extra guest",
      "Agreed by phone",
      "Customer called",
      "LC-001",
      "LC-002",
      "New travel dates",
      "15/01/2030",
      "10:00 03/12/2029",
      locale === "vi" ? "Người lớn" : "Adult",
      locale === "vi" ? "Khách yêu cầu hủy" : "Customer requested cancellation",
    ]) {
      assert.ok(html.includes(value), value);
    }

    assert.ok(!html.includes("Unchanged private note"));
    assert.ok(!html.includes("&quot;"));
    assert.ok(!html.includes("<button"));
  }
});

test("history handles loading and empty responses within the current reader and booking scope", () => {
  const queryClient = new QueryClient();
  queryClient.setQueryData(["booking-history", reader, "en", "booking"], []);
  queryClient.setQueryData(
    ["booking-history", { actorId: "other", roleId: "sales" }, "en", "booking"],
    [
      {
        id: "private",
        action: "created",
        actorUserId: "private-actor",
        createdAt: "2029-12-01T03:00:00Z",
        afterJson: JSON.stringify({ name: "Private contact" }),
      },
    ],
  );
  const html = renderOverview(
    BookingHistory,
    { id: "booking", reader, locale: "en" },
    { locale: "en", queryClient },
  );

  assert.ok(html.includes("No changes recorded."));
  assert.ok(!html.includes("Private contact"));
  assert.ok(
    renderOverview(
      BookingHistory,
      { id: "another-booking", reader, locale: "en" },
      { locale: "en", queryClient },
    ).includes('role="status"'),
  );
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { BookingCustomerPicker } =
  await import("../features/bookings/components/booking-customer-picker.tsx");
const { BookingDuplicateWarning } =
  await import("../features/bookings/components/booking-sheet.tsx");
const reader = { actorId: "staff", roleId: "sales" };

test("customer picker stays blank until an account is selected in both locales", () => {
  for (const [locale, label] of [
    ["vi", "Tài khoản của khách hàng"],
    ["en", "Customer account"],
  ]) {
    const queryClient = new QueryClient();
    queryClient.setQueryData(
      ["booking-customers", reader, ""],
      [
        {
          userId: "customer-123",
          name: "Account name",
          email: "account@example.com",
        },
      ],
    );
    const html = renderOverview(
      BookingCustomerPicker,
      { reader, onSelect() {} },
      { locale, queryClient },
    );
    assert.ok(html.includes(label));
    assert.ok(html.includes('name="customerUserId"'));
    assert.doesNotMatch(html, /<input\b[^>]*\bplaceholder=/);
    assert.match(html, /<span class="truncate"><\/span>/);
  }
});

test("duplicate warning shows related codes and both decisions in Vietnamese and English", () => {
  for (const [locale, stop, proceed] of [
    ["vi", "Dừng, kiểm tra lại", "Tiếp tục tạo đơn mới"],
    ["en", "Stop and review", "Continue with a new booking"],
  ]) {
    const html = renderOverview(
      BookingDuplicateWarning,
      {
        codes: ["DT-001", "DT-002"],
        pending: false,
        onStop() {},
        onContinue() {},
      },
      { locale },
    );
    assert.ok(html.includes("DT-001, DT-002"));
    assert.ok(html.includes(stop));
    assert.ok(html.includes(proceed));
  }
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { CustomerBookingPaymentTracker } =
  await import("../features/customer-bookings/components/customer-booking-payment.tsx");

const booking = {
  id: "26426df0-eaaf-44b7-b064-f40d4ded37ae",
  code: "DT-012",
  status: "pending",
  tourTitle: "Mountain tour",
  departureDate: "2099-01-12",
  totalVnd: 10_000_000,
  remainingVnd: 10_000_000,
  holdExpiresAt: "2099-01-11T03:30:00.000Z",
};

const payment = {
  id: "89b39a07-1f54-4db8-87f5-c1e0087a3c27",
  code: "PAY-012",
  status: "PENDING",
  amountVnd: 3_000_000,
  expiresAt: "2099-01-11T03:15:00.000Z",
  transfer: {
    bankCode: "Vietcombank",
    accountName: "TAI KHOAN THU",
    accountNumber: "0012345678",
    content: "PAY-012 DT-012",
  },
};

test("a pending deposit displays its transfer details, both timers and QR actions", () => {
  const html = renderOverview(
    CustomerBookingPaymentTracker,
    { initialPayment: { booking, payment }, userId: "customer-a" },
    { locale: "en" },
  );

  for (const text of [
    booking.code,
    booking.tourTitle,
    "12/01/2099",
    "10,000,000",
    "3,000,000",
    "7,000,000",
    payment.transfer.bankCode,
    payment.transfer.accountName,
    payment.transfer.accountNumber,
    payment.transfer.content,
    "Check payment",
    "Download QR",
  ]) {
    assert.ok(html.includes(text));
  }

  assert.equal(html.match(/role="timer"/g)?.length, 2);
  assert.equal(html.match(/aria-label="Copy [^"]+"/g)?.length, 5);
  assert.match(html, /download="PAY-012"/);
  assert.match(html, /\/payments\/89b39a07-1f54-4db8-87f5-c1e0087a3c27\/qr/);
});

test("payment success shows the booking and localized detail link without transfer controls", () => {
  for (const [locale, label] of [
    ["en", "View booking"],
    ["vi", "Xem đơn đặt tour"],
  ]) {
    const html = renderOverview(
      CustomerBookingPaymentTracker,
      {
        initialPayment: {
          booking: { ...booking, status: "confirmed", remainingVnd: 7_000_000 },
          payment: { ...payment, status: "SUCCEEDED", transfer: undefined },
        },
        userId: "customer-a",
      },
      { locale },
    );

    assert.ok(html.includes(label));
    assert.ok(html.includes(`/account/bookings/${booking.id}`));
    assert.ok(html.includes(booking.code));
    assert.ok(html.includes(booking.tourTitle));
    assert.doesNotMatch(html, /role="timer"|download="/);
  }
});

test("a transfer that needs review on a cancelled booking shows the owner how to check before paying again", () => {
  for (const [locale, title, guidance] of [
    [
      "en",
      "Transfer needs review",
      "check with us before sending another transfer",
    ],
    [
      "vi",
      "Giao dịch cần kiểm tra",
      "liên hệ để xác minh trước khi chuyển lại",
    ],
  ]) {
    const html = renderOverview(
      CustomerBookingPaymentTracker,
      {
        initialPayment: {
          booking: { ...booking, status: "cancelled" },
          payment: { ...payment, status: "CANCELLED", transfer: undefined },
          transferNeedsReview: true,
        },
        userId: "customer-a",
      },
      { locale },
    );

    assert.ok(html.includes(title));
    assert.ok(html.includes(guidance));
    assert.ok(html.includes(booking.code));
    assert.match(html, /href="[^"]*\/contacts"/);
    assert.doesNotMatch(html, /Download QR|Tải mã QR/);
  }
});

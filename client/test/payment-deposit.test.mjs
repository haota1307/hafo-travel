import assert from "node:assert/strict";
import { test } from "node:test";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { PaymentAmountFields } =
  await import("../features/payments/components/payment-amount-fields.tsx");

test("staff can edit a 30 percent deposit in either currency or percent until paid", () => {
  const order = {
    totalVnd: 10_000_000,
    remainingVnd: 10_000_000,
    pendingVnd: 0,
    depositPaid: false,
  };
  const value = { paymentType: "deposit" };
  const fields = renderOverview(PaymentAmountFields, { order, value });

  assert.match(fields, /Đặt cọc/);
  assert.doesNotMatch(fields, /Thanh toán bổ sung/);
  assert.match(fields, /Thanh toán toàn bộ/);
  assert.match(fields, /value="30"/);
  assert.match(fields, /value="3000000"/);

  const edited = renderOverview(
    PaymentAmountFields,
    { order, value: { ...value, percent: "12.5" } },
    { locale: "en" },
  );
  assert.match(edited, /Deposit/);
  assert.match(edited, /value="1250000"/);

  const custom = renderOverview(PaymentAmountFields, {
    order,
    value: { ...value, amount: "2100000" },
  });
  assert.match(custom, /value="21"/);

  const paid = renderOverview(PaymentAmountFields, {
    order: { ...order, depositPaid: true, remainingVnd: 7_000_000 },
    value: { paymentType: "full" },
  });
  assert.doesNotMatch(paid, /Đặt cọc/);
});

test("after a deposit the additional amount defaults to the balance and accounts for pending requests", () => {
  const order = {
    totalVnd: 10_000_000,
    remainingVnd: 7_000_000,
    pendingVnd: 0,
    depositPaid: true,
  };
  const value = { paymentType: "supplement" };
  const fields = renderOverview(PaymentAmountFields, { order, value });

  assert.match(fields, /Thanh toán bổ sung/);
  assert.match(fields, /Thanh toán toàn bộ/);
  assert.doesNotMatch(fields, /Đặt cọc/);
  assert.match(fields, /value="7000000"/);

  const pending = renderOverview(
    PaymentAmountFields,
    {
      order: { ...order, pendingVnd: 2_000_000 },
      value: { ...value, amount: "2000000" },
    },
    { locale: "en" },
  );

  assert.match(pending, /Additional payment/);
  assert.match(pending, /max="5000000"/);
  assert.match(pending, /value="2000000"/);
  assert.match(pending, /5,000,000/);
});

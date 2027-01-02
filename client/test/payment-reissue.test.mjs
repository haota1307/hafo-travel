import assert from "node:assert/strict";
import { test } from "node:test";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { PaymentActions } =
  await import("../features/payments/components/payment-actions.tsx");

const viewPayments = ["UI:dashboard/payments", "payment.read"];

test("switching a pending booking QR to cash requires both cancellation and collection permissions", () => {
  const record = {
    method: "transfer",
    status: "PENDING",
    bookingCode: "DT-016",
    paymentType: "deposit",
  };
  const props = {
    record,
    reader: { actorId: "staff", roleId: "finance" },
    permissions: [...viewPayments, "payment.cancel", "payment.collect_cash"],
  };

  assert.match(renderOverview(PaymentActions, props), /Đổi sang tiền mặt/);
  assert.match(
    renderOverview(PaymentActions, props, { locale: "en" }),
    /Switch to cash/,
  );

  for (const grant of props.permissions) {
    assert.doesNotMatch(
      renderOverview(PaymentActions, {
        ...props,
        permissions: props.permissions.filter((code) => code !== grant),
      }),
      /Đổi sang tiền mặt/,
    );
  }

  for (const changes of [
    { status: "SUCCEEDED" },
    { status: "EXPIRED" },
    { method: "cash" },
    { bookingCode: undefined },
  ]) {
    assert.doesNotMatch(
      renderOverview(PaymentActions, {
        ...props,
        record: { ...record, ...changes },
      }),
      /Đổi sang tiền mặt/,
    );
  }
});

test("only creators can reissue an eligible expired or shortened transfer QR", () => {
  const record = { method: "transfer", status: "EXPIRED", canReissue: true };
  const props = {
    record,
    reader: { actorId: "staff", roleId: "finance" },
    permissions: [...viewPayments, "payment.create"],
  };

  assert.match(renderOverview(PaymentActions, props), /Cấp lại QR/);
  assert.match(
    renderOverview(
      PaymentActions,
      { ...props, record: { ...record, status: "CANCELLED" } },
      { locale: "en" },
    ),
    /Reissue QR/,
  );
  assert.doesNotMatch(
    renderOverview(PaymentActions, {
      ...props,
      permissions: [...viewPayments, "payment.cancel"],
    }),
    /Cấp lại QR/,
  );

  for (const overrides of [
    { canReissue: false },
    { status: "PENDING" },
    { status: "SUCCEEDED" },
    { method: "cash" },
  ]) {
    assert.doesNotMatch(
      renderOverview(PaymentActions, {
        ...props,
        record: { ...record, ...overrides },
      }),
      /Cấp lại QR/,
    );
  }
});

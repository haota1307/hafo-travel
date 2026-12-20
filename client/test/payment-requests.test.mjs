import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { paymentsApi } = await import("../features/payments/payments.api.ts");
const { useCreatePayment, useVoidCash } =
  await import("../features/payments/payments.queries.ts");

const bookingId = "ae4112c0-49fe-4144-a16b-bdb2277eb1c0";
const paymentId = "3ab7c159-eee2-48ce-971a-d0a4955ff938";

beforeEach((t) => {
  globalThis.window = {};
  t.after(() => {
    delete globalThis.window;
  });
});

function renderCashier() {
  const reader = { actorId: "staff", roleId: "finance" };
  const queryClient = new QueryClient();
  let collect;
  let voidReceipt;

  renderOverview(
    function Cashier() {
      collect = useCreatePayment(reader);
      voidReceipt = useVoidCash(reader, paymentId);

      return null;
    },
    {},
    { queryClient },
  );

  return { reader, queryClient, collect, voidReceipt };
}

test("recording and voiding a cash receipt refresh the booking linked to an inquiry", async (t) => {
  const { reader, queryClient, collect, voidReceipt } = renderCashier();
  const queryKey = ["inquiry-bookings", reader, "vi", "inquiry", 1];
  const input = {
    bookingId,
    amount: 3_000_000,
    paymentType: "deposit",
    occurredAt: "2026-12-20T10:00:00+07:00",
  };
  const payment = {
    paymentId,
    collectionId: "collection",
    paymentCode: "PAY12345",
    referenceId: bookingId,
    amount: input.amount,
    method: "cash",
    createdAt: "2026-12-20T03:01:00Z",
    expiresAt: "",
    description: "DT-001",
  };
  let paidVnd = 0;

  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.endsWith("/payments/cash")) {
      assert.deepEqual(JSON.parse(options.body), input);
      paidVnd = input.amount;

      return Response.json({ ...payment, status: "SUCCEEDED" });
    }
    if (url.endsWith("/void-cash")) {
      assert.deepEqual(JSON.parse(options.body), { reason: "Wrong amount" });
      paidVnd = 0;

      return Response.json({ ...payment, status: "CANCELLED" });
    }

    return Response.json({
      id: bookingId,
      name: "An",
      code: "DT-001",
      status: "confirmed",
      holdExpiresAt: payment.createdAt,
      createdAt: payment.createdAt,
      totalVnd: 10_000_000,
      pendingVnd: 0,
      paidVnd,
      depositPaid: false,
      remainingVnd: 10_000_000,
    });
  });

  const readBooking = () =>
    queryClient.fetchQuery({
      queryKey,
      queryFn: async () => ({ paidVnd }),
      staleTime: Infinity,
    });

  assert.equal((await readBooking()).paidVnd, 0);
  await collect.mutateAsync(input);
  assert.equal((await readBooking()).paidVnd, 3_000_000);
  const balance = await voidReceipt.mutateAsync({ reason: "  Wrong amount " });
  assert.equal(balance.remainingVnd, 10_000_000);
  assert.equal((await readBooking()).paidVnd, 0);
});

test("invalid or ambiguous cash and QR requests never reach the BFF", async (t) => {
  const post = t.mock.method(globalThis, "fetch", async () =>
    Response.json({}, { status: 400 }),
  );
  const order = { bookingId, amount: 3_000_000, paymentType: "deposit" };

  for (const fields of [
    { occurredAt: "2026-12-20T09:00:00" },
    { occurredAt: "2026-12-20T09:00:00Z", expiresInMinutes: 15 },
    { occurredAt: "2026-12-20T09:00:00Z", replacePaymentId: "invalid" },
    { expiresInMinutes: 0 },
    { expiresInMinutes: 15, amount: 0 },
  ]) {
    await assert.rejects(
      async () => paymentsApi.create({ ...order, ...fields }, "staff"),
      { name: "ZodError" },
    );
  }

  assert.equal(post.mock.callCount(), 0);
});

test("a cash conflict refreshes the balance before the cashier retries", async (t) => {
  const { reader, queryClient, collect } = renderCashier();
  const queryKey = ["booking-balance", reader, bookingId];

  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ message: "BOOKING_PAYMENT_UNAVAILABLE" }, { status: 409 }),
  );
  queryClient.setQueryData(queryKey, { remainingVnd: 10_000_000 });

  await assert.rejects(
    collect.mutateAsync({
      bookingId,
      amount: 10_000_000,
      paymentType: "full",
      occurredAt: "2026-12-20T10:00:00+07:00",
    }),
    { status: 409 },
  );
  const balance = await queryClient.fetchQuery({
    queryKey,
    queryFn: async () => ({ remainingVnd: 7_000_000 }),
    staleTime: Infinity,
  });
  assert.equal(balance.remainingVnd, 7_000_000);
});

test("cancellation needs a reason and reissued QR codes need a valid duration", async (t) => {
  const post = t.mock.method(globalThis, "fetch", async () =>
    Response.json({}, { status: 400 }),
  );

  for (const send of [
    () => paymentsApi.reissue(paymentId, { expiresInMinutes: -1 }, "staff"),
    () => paymentsApi.voidCash(paymentId, { reason: " " }),
    () => paymentsApi.cancel(paymentId, { reason: " " }),
    () => paymentsApi.bulkCancel({ paymentIds: [paymentId], reason: " " }),
    () => paymentsApi.bulkCancel({ paymentIds: [], reason: "Duplicate" }),
  ]) {
    await assert.rejects(async () => send(), { name: "ZodError" });
  }

  assert.equal(post.mock.callCount(), 0);
});

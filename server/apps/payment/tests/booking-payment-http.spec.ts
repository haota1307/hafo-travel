import { randomBytes, randomUUID } from 'node:crypto';

import { waitForKafka } from '@common/kafka-test/kafka-fixture';
import { PaymentHttpFixture } from '@payment/test/payment-http-fixture';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import type { AuditEvent } from '@common/interfaces/grpc/audit/v1/audit';
import type {
  Booking,
  BookingDepartureList,
  BookingHistoryList,
} from '@common/interfaces/grpc/booking/v1/booking';
import type {
  Payment,
  PaymentActivity,
  ListTransactionsResponse,
} from '@common/interfaces/grpc/payment/v1/payment';

import { AuditController } from '@bff/audit/controllers/audit.controller';
import { AuditHistoryFixture } from '@bff/test/audit-history-fixture';
import { createBookingDelivery } from '@bff/test/fixtures/booking-audit.fixture';
import { PaymentCancellationController } from '@bff/payment/controllers/payment-cancellation.controller';
import { PaymentCreateController } from '@bff/payment/controllers/payment-create.controller';
import { PaymentReadController } from '@bff/payment/controllers/payment-read.controller';
import { BookingPaymentController } from '@booking/reservation/controllers/booking-payment.controller';
import { BookingPaymentRepository } from '@booking/reservation/repositories/booking-payment.repository';
import { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';
import { bookingFixture } from '@bff/test/fixtures/booking.fixture';
import { describePayment, PaymentFixture } from '@payment/test/payment-fixture';
import {
  kafka,
  startBookingConsumer,
  transfer,
  replayPayment,
  waitForReceipts,
} from '@payment/test/booking-payment.fixture';

jest.mock(
  '@common/audit-delivery/topics',
  () => jest.requireActual('@bff/test/audit-kafka-fixture').topics,
);

jest.mock(
  '@booking/reservation/payment-topics',
  () =>
    jest.requireActual('@payment/test/booking-payment.fixture').kafka.topics,
);

const describeBookingPayment = process.env['BOOKING_TEST_DATABASE_URL']
  ? describePayment
  : describe.skip;

describeBookingPayment('Collect booking payments over BFF HTTP', () => {
  const booking = bookingFixture();
  const mongoUri = process.env['OUTBOX_TEST_MONGODB_URL'];
  const audit = mongoUri ? new AuditHistoryFixture(mongoUri) : undefined;
  let delivery: Awaited<ReturnType<typeof createBookingDelivery>>;
  const bank = new PaymentHttpFixture();
  const secret = randomUUID();
  const payment = new PaymentFixture(
    {
      PAYMENT_MODE: 'test',
      PAYMENT_TEST_BANK_CODE: 'Vietcombank',
      PAYMENT_TEST_ACCOUNT_NUMBER: '0012345678',
      PAYMENT_TEST_ACCOUNT_NAME: 'TAI KHOAN THU',
      PAYMENT_TEST_WEBHOOK_SECRET: secret,
      PAYMENT_TEST_API_TOKEN: randomUUID(),
    },
    kafka,
  );
  let base: string;
  let now = new Date();
  let issuedAt: Date | undefined;
  let consumer: Awaited<ReturnType<typeof startBookingConsumer>>;

  beforeAll(async () => {
    const auditClient = await audit?.startService();
    payment.clock = { now: () => issuedAt ?? new Date() };

    if (audit) {
      payment.producerOptions = { mode: 'BOTH', startPosition: 'EARLIEST' };
    }

    await kafka.observe([
      'expired',
      'succeeded',
      'reconciliationRequired',
      'reconciled',
      'cancelled',
      'cancelledV2',
    ]);
    await payment.start();
    await bank.start(payment);
    await booking.initialize();

    if (audit) {
      delivery = await createBookingDelivery(booking.postgres);
      await delivery.init();
    }

    consumer = await startBookingConsumer(booking.postgres, () => now);

    const payments = {
      provide: GRPC_SERVICES.PAYMENT_SERVICE,
      useValue: payment.client,
    };
    base = await booking.start({
      now: () => now,
      permissions: (request) =>
        [
          'UI:dashboard/bookings',
          'booking.get_all',
          'booking.create',
          'booking.confirm',
          'booking.cancel',
          'booking.adjust_price',
          'booking.update',
          'booking.change_departure',
          'UI:dashboard/payments',
          'UI:dashboard/transactions',
          'payment.read',
          'UI:dashboard/tours',
          'tour.get_all',
          'audit.get_all',
          ...(request.get('x-test-reader')
            ? []
            : [
                'payment.create',
                'payment.cancel',
                'payment.collect_cash',
                'payment.void_cash',
              ]),
        ].filter((grant) => {
          const only = request.get('x-test-only');

          return (
            (!only || only.split(',').includes(grant)) &&
            grant !== request.get('x-test-deny')
          );
        }),
      rpc: {
        controllers: [BookingPaymentController],
        providers: [payments, BookingPaymentRepository, BookingPaymentService],
      },
      http: {
        controllers: [
          ...(auditClient ? [AuditController] : []),
          PaymentReadController,
          PaymentCreateController,
          PaymentCancellationController,
        ],
        providers: [
          payments,
          ...(auditClient
            ? [{ provide: GRPC_SERVICES.AUDIT_SERVICE, useValue: auditClient }]
            : []),
        ],
      },
    });
  }, 30000);

  beforeEach(() => {
    now = new Date();
    issuedAt = undefined;
  });

  afterAll(async () => {
    await bank.close();
    await payment.close();
    await kafka.close();
    await delivery?.close();
    await audit?.close();
    await booking.close();
  }, 20000);

  async function read<T>(path: string) {
    const response = await fetch(`${base}/${path}`);

    expect(response.status).toBe(200);

    return response.json() as Promise<T>;
  }

  async function seats(id: string, processId = randomUUID()) {
    const response = await fetch(`${base}/bookings/departures`, {
      headers: { 'x-test-process': processId },
    });

    expect(response.status).toBe(200);

    const { items } = (await response.json()) as BookingDepartureList;

    return items.find((item) => item.id === id);
  }

  async function events(search: string, count: number) {
    let events: AuditEvent[] = [];

    await waitForKafka(async () => {
      const page = await read<{ events: AuditEvent[] }>(
        `audit/events?search=${search}&page=1`,
      );

      events = page.events;

      return events.length >= count;
    }, 20_000);

    expect(events).toHaveLength(count);
    expect(JSON.stringify(events)).not.toMatch(
      /Incorrect cash deposit|Group rate|Customer provided bank statement|Changed collection instructions|Vietcombank|0012345678|accountNumber|bankCode|amount|content|providerTransactionId|referenceCode|private-|Customer changed plans|Handled outside|Revised rate|SB2030|SB2032|"5000000"|"21700000"/i,
    );

    return events;
  }

  async function checkCancellation(
    qr: Payment,
    reason: string,
    actorUserId?: string,
  ) {
    const { history } = await read<PaymentActivity>(
      `payments/${qr.paymentId}/activity`,
    );
    const cancellation = history.find(
      (entry) =>
        entry.paymentCode === qr.paymentCode && entry.action === 'CANCELLED',
    );
    const actor = actorUserId
      ? { type: 'staff', userId: actorUserId }
      : { type: 'system' };

    expect(cancellation).toBeDefined();
    expect(cancellation?.actorUserId).toBe(actorUserId);

    const records = await events(qr.paymentCode, 2);
    const cancelled = records.find(
      (event) => event.action === 'payment.cancel',
    );

    expect(cancelled).toMatchObject({
      actor,
      target: { id: qr.paymentId, code: qr.paymentCode },
      occurredAt: cancellation?.performedAt,
      changes: {
        details: {
          fields: [
            { name: 'status', before: 'PENDING', after: 'CANCELLED' },
            { name: 'reason', after: reason },
          ],
        },
      },
    });

    return cancelled?.processId;
  }

  async function makeOrder(tourId = booking.tourId) {
    const departureId = await booking.departure(
      10,
      '2030-01-12',
      5_900_000,
      0,
      'open',
      tourId,
    );
    const response = await booking.create({ ...booking.body, departureId });

    expect(response.status).toBe(201);

    return response.json() as Promise<Booking>;
  }

  function create(bookingId: string, data = {}, headers = {}) {
    return fetch(`${base}/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': randomUUID(),
        ...headers,
      },
      body: JSON.stringify({ bookingId, amount: 21_700_000, ...data }),
    });
  }

  it('selects an existing booking and collects the full amount without exposing personal contact fields', async () => {
    const order = (await (await booking.create()).json()) as Booking;
    const choices = await fetch(
      `${base}/payments/bookings/options?search=an%40example.com`,
    );

    expect(choices.status).toBe(200);
    expect(await choices.json()).toEqual({
      items: [{ id: order.id, code: order.code, name: order.name }],
    });

    const balance = await fetch(`${base}/payments/bookings/${order.id}`);

    expect(await balance.json()).toMatchObject({
      totalVnd: 21_700_000,
      pendingVnd: 0,
      paidVnd: 0,
      remainingVnd: 21_700_000,
    });

    const response = await create(order.id);

    expect(response.status).toBe(201);

    const qr = (await response.json()) as Payment;

    expect(qr).toMatchObject({
      referenceId: order.id,
      bookingCode: order.code,
      customerName: order.name,
      createdBy: 'booking-staff',
      paymentType: 'full',
      amount: 21_700_000,
      currency: 'VND',
      status: 'PENDING',
      bankTransfer: { transferContent: qr.paymentCode },
    });
    expect(
      new Date(qr.expiresAt).getTime() - new Date(qr.createdAt).getTime(),
    ).toBe(900_000);
    expect(JSON.stringify(qr)).not.toContain(order.email);
    expect(
      await (await fetch(`${base}/payments/${qr.paymentId}`)).json(),
    ).toEqual(qr);
    expect(
      await (await fetch(`${base}/payments/bookings/${order.id}`)).json(),
    ).toMatchObject({
      paidVnd: 0,
      pendingVnd: 21_700_000,
      remainingVnd: 21_700_000,
    });
  });

  it('opens only requests for the selected booking and enforces both read grants', async () => {
    const order = await makeOrder();
    const qr = (await (await create(order.id)).json()) as Payment;
    const path = `${base}/payments/bookings/${order.id}/requests`;
    const read = await fetch(path, { headers: { 'x-test-reader': 'yes' } });

    expect(read.status).toBe(200);
    expect(await read.json()).toEqual({ payments: [qr], total: 1 });

    const activity = await fetch(`${base}/payments/${qr.paymentId}/activity`);

    expect(await activity.json()).toMatchObject({
      transactions: [],
      history: [{ action: 'CREATED', paymentCode: qr.paymentCode }],
    });

    const bookingDetail = await fetch(`${base}/bookings/${order.id}`, {
      headers: { 'x-test-deny': 'booking.get_all' },
    });

    expect(bookingDetail.status).toBe(403);

    for (const deny of [
      'UI:dashboard/bookings',
      'booking.get_all',
      'UI:dashboard/payments',
      'payment.read',
    ]) {
      const denied = await fetch(path, { headers: { 'x-test-deny': deny } });

      expect(denied.status).toBe(403);
    }
  });

  it('caps a default QR at the seat hold and replays the same QR after a lost response', async () => {
    const holdExpiresAt = new Date(now.getTime() + 300_000).toISOString();
    const order = (await (
      await booking.create({ ...booking.body, holdExpiresAt })
    ).json()) as Booking;
    const headers = { 'Idempotency-Key': randomUUID() };

    await expect(
      create(order.id, {}, { ...headers, 'x-test-drop-response': 'yes' }),
    ).rejects.toThrow();

    const retry = await create(order.id, {}, headers);

    expect(retry.status).toBe(201);

    const qr = (await retry.json()) as Payment;

    expect(qr.expiresAt).toBe(holdExpiresAt);
    expect(await (await create(order.id, {}, headers)).json()).toEqual(qr);
    expect(
      (await create(order.id, { expiresInMinutes: 1 }, headers)).status,
    ).toBe(409);
    expect(
      (await create(order.id, {}, { ...headers, 'x-test-actor': 'other' }))
        .status,
    ).toBe(409);
    expect(
      (await create(order.id, {}, { ...headers, 'x-test-reader': 'yes' }))
        .status,
    ).toBe(403);
  });

  it('admits one concurrent request and keeps the settled balance after the signed transfer', async () => {
    const order = await makeOrder();
    const { departureId } = order;
    const contenders = await Promise.all(
      ['staff-a', 'staff-b'].map((actor) =>
        create(order.id, { expiresInMinutes: 20 }, { 'x-test-actor': actor }),
      ),
    );

    expect(contenders.map((item) => item.status).sort()).toEqual([201, 409]);

    const qr = (await contenders.find((item) => item.ok)?.json()) as Payment;

    expect(Date.parse(qr.expiresAt) - Date.parse(qr.createdAt)).toBe(1_200_000);

    expect(await seats(departureId)).toMatchObject({
      heldSeats: 4,
      confirmedSeats: 0,
      remainingSeats: 6,
    });

    const paidAt = new Date().toISOString();

    await transfer(bank.base, secret, 1234, qr.paymentCode, qr.amount, paidAt);
    await waitForKafka(() =>
      kafka.messages.some((message) => message.key === qr.paymentId),
    );
    const unpaid = await makeOrder();
    const unpaidQr = (await (await create(unpaid.id)).json()) as Payment;

    await replayPayment(qr.paymentId, unpaidQr);

    expect(await read<Booking>(`bookings/${unpaid.id}`)).toMatchObject({
      status: 'pending',
      paidVnd: 0,
    });

    expect(
      await (await fetch(`${base}/payments/bookings/${order.id}`)).json(),
    ).toMatchObject({ paidVnd: 21_700_000, pendingVnd: 0, remainingVnd: 0 });
    expect((await create(order.id)).status).toBe(409);
    expect(
      await (
        await fetch(
          `${base}/payments?status=SUCCEEDED&search=${qr.paymentCode}`,
        )
      ).json(),
    ).toMatchObject({
      payments: [{ paymentId: qr.paymentId, paidAt }],
      total: 1,
    });
    expect(await read<Booking>(`bookings/${order.id}`)).toMatchObject({
      status: 'confirmed',
      paymentStatus: 'paid',
      confirmedBy: 'system',
      paidVnd: 21_700_000,
      remainingVnd: 0,
    });
    expect(
      await (await fetch(`${base}/payments/transactions`)).json(),
    ).toMatchObject({
      transactions: [
        {
          status: 'MATCHED',
          bookingCode: order.code,
          customerName: order.name,
        },
      ],
    });
    expect(await read<Payment>(`payments/${qr.paymentId}`)).toMatchObject({
      status: 'SUCCEEDED',
    });
    expect(await seats(departureId)).toMatchObject({
      heldSeats: 0,
      confirmedSeats: 4,
      remainingSeats: 6,
    });

    const { items } = await read<BookingHistoryList>(
      `bookings/${order.id}/history`,
    );

    expect(items.filter((item) => item.action === 'confirmed')).toMatchObject([
      { actorUserId: 'system' },
    ]);

    if (audit) {
      const { history, transactions } = await read<PaymentActivity>(
        `payments/${qr.paymentId}/activity`,
      );
      const { transactionId } = transactions[0];
      const [receipt] = await events(transactionId, 1);
      const actor = { type: 'system' };

      expect(receipt).toMatchObject({
        action: 'transaction.receive',
        actor,
        occurredAt: history[1].performedAt,
      });
      expect(await events(qr.paymentCode, 2)).toMatchObject([
        {
          action: 'payment.succeed',
          actor,
          processId: receipt.processId,
          occurredAt: history[1].performedAt,
        },
        {
          action: 'payment.create',
          actor: { type: 'staff', userId: qr.createdBy },
          occurredAt: qr.createdAt,
        },
      ]);

      const confirmation = (await events(order.code, 2)).find(
        (event) => event.action === 'booking.confirm',
      );
      expect(confirmation).toMatchObject({
        actor,
        processId: receipt.processId,
        occurredAt: items.find((item) => item.action === 'confirmed')
          ?.createdAt,
        changes: {
          details: {
            fields: [{ name: 'status', before: 'pending', after: 'confirmed' }],
          },
        },
      });
      const denied = await fetch(`${base}/audit/events`, {
        headers: { 'x-test-only': 'payment.read' },
      });
      expect(denied.status).toBe(403);
    }
  }, 20_000);

  it('keeps the staff confirmation while counting the webhook and sync once and flagging a second transfer', async () => {
    const order = await makeOrder();
    const confirmation = await fetch(`${base}/bookings/${order.id}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });

    expect(await confirmation.json()).toMatchObject({
      status: 'confirmed',
      confirmedBy: 'booking-staff',
      paidVnd: 0,
      remainingVnd: 21_700_000,
    });

    const qr = (await (await create(order.id)).json()) as Payment;
    const date = new Date().toISOString();
    const post = globalThis.fetch;

    await transfer(bank.base, secret, 2030, qr.paymentCode, qr.amount, date);
    await transfer(bank.base, secret, 2030, qr.paymentCode, qr.amount, date);

    const operator = randomBytes(12).toString('hex');
    const rows = [
      {
        id: randomUUID(),
        transaction_content: qr.paymentCode,
        reference_number: 'SB2030',
      },
      {
        id: randomUUID(),
        transaction_content: 'private-transfer',
        reference_number: 'SB2032',
      },
    ];

    const provider = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) => {
        expect(new URL(String(input)).origin).toBe(
          'https://userapi-sandbox.sepay.vn',
        );

        return Response.json({
          status: 'success',
          data: rows.map((row) => ({
            ...row,
            bank_brand_name: 'Vietcombank',
            account_number: '0012345678',
            transaction_date: date,
            transfer_type: 'in',
            amount_in: qr.amount,
            code: null,
          })),
          meta: {
            pagination: { current_page: 1, last_page: 1, has_more: false },
          },
        });
      });

    try {
      for (let run = 0; run < 2; run++) {
        const response = await post(bank.base + '/payments/transactions/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization:
              'Bearer ' + bank.transactionToken('payment.sync', operator),
          },
          body: JSON.stringify({ from: qr.createdAt, to: date }),
        });

        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({ data: { processed: 2 } });
      }
    } finally {
      provider.mockRestore();
    }

    await transfer(bank.base, secret, 2031, qr.paymentCode);
    await waitForKafka(
      async () =>
        (await read<Booking>(`bookings/${order.id}`)).paymentStatus === 'paid',
    );

    const { transactions } = await read<ListTransactionsResponse>(
      'payments/transactions',
    );
    const { items } = await read<BookingHistoryList>(
      `bookings/${order.id}/history`,
    );

    expect(
      transactions.filter((item) => item.content === qr.paymentCode),
    ).toHaveLength(2);

    if (audit) {
      const synced = transactions.filter(
        (item) => item.referenceCode === 'SB2032',
      );
      expect(synced).toHaveLength(1);
      expect(await events(synced[0].transactionId, 1)).toMatchObject([
        {
          action: 'transaction.receive',
          actor: { type: 'staff', userId: operator },
          changes: {
            details: {
              fields: [
                { name: 'status', after: 'RECONCILIATION_REQUIRED' },
                { name: 'reason', after: 'MISSING_CODE' },
                { name: 'operation', after: 'SYNC' },
              ],
            },
          },
        },
      ]);
      const webhook = transactions.filter(
        (item) => item.referenceCode === 'SB2030',
      );
      expect(await events(webhook[0].transactionId, 1)).toMatchObject([
        { action: 'transaction.receive', actor: { type: 'system' } },
      ]);
    }

    expect(transactions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ referenceCode: 'SB2030', status: 'MATCHED' }),
        expect.objectContaining({
          referenceCode: 'SB2031',
          status: 'RECONCILIATION_REQUIRED',
          reason: 'ALREADY_PAID',
        }),
      ]),
    );
    expect(await read<Booking>(`bookings/${order.id}`)).toMatchObject({
      confirmedBy: 'booking-staff',
      paidVnd: 21_700_000,
      remainingVnd: 0,
    });
    expect(items.filter((item) => item.action === 'confirmed')).toMatchObject([
      { actorUserId: 'booking-staff' },
    ]);
    expect(await seats(order.departureId)).toMatchObject({
      heldSeats: 0,
      confirmedSeats: 4,
      remainingSeats: 6,
    });

    const path = `${base}/payments/${qr.paymentId}/activity`;
    const response = await fetch(path);

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      transactions: [
        {
          status: 'RECONCILIATION_REQUIRED',
          referenceCode: 'SB2031',
          reason: 'ALREADY_PAID',
        },
        { status: 'MATCHED', referenceCode: 'SB2030', paymentId: qr.paymentId },
      ],
      history: [
        {
          action: 'CREATED',
          actorUserId: qr.createdBy,
          performedAt: qr.createdAt,
          paymentCode: qr.paymentCode,
        },
        {
          action: 'SUCCEEDED',
          performedAt: expect.any(String),
          paymentCode: qr.paymentCode,
        },
      ],
    });
    expect(
      (await fetch(path, { headers: { 'x-test-deny': 'payment.read' } }))
        .status,
    ).toBe(403);
  });

  it('queues unmatched, split, excess and late transfers and closes an unmatched case once without changing money or seats', async () => {
    const order = await makeOrder();
    const qr = (await (await create(order.id)).json()) as Payment;
    const late = new Date(Date.parse(qr.expiresAt) + 1000).toISOString();

    await transfer(bank.base, secret, 3001, 'No code');
    await transfer(bank.base, secret, 3002, qr.paymentCode, 10_000_000);
    await transfer(bank.base, secret, 3003, qr.paymentCode, 11_700_000);
    await transfer(bank.base, secret, 3004, qr.paymentCode, 22_000_000);
    await transfer(bank.base, secret, 3005, qr.paymentCode, qr.amount, late);

    const queue =
      'payments/transactions?status=RECONCILIATION_REQUIRED&search=SB300';
    const { transactions, total } = await read<ListTransactionsResponse>(queue);
    const reasons = Object.fromEntries(
      transactions.map((item) => [item.referenceCode, item.reason]),
    );

    expect(reasons).toMatchObject({
      SB3001: 'MISSING_CODE',
      SB3002: 'UNDERPAID',
      SB3003: 'UNDERPAID',
      SB3004: 'OVERPAID',
      SB3005: 'EXPIRED',
    });

    const transactionId = transactions.find(
      (item) => item.referenceCode === 'SB3001',
    )?.transactionId;
    const path = `payments/transactions/${transactionId}`;
    const actorUserId = randomBytes(12).toString('hex');
    const resolve = (reason: string) =>
      fetch(`${bank.base}/${path}/resolve`, {
        method: 'POST',
        headers: {
          Authorization:
            'Bearer ' + bank.transactionToken('payment.reconcile', actorUserId),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ reason }),
      });
    const reason = 'Handled outside the booking system';

    expect((await resolve(reason)).status).toBe(200);
    expect((await resolve('Overwrite the decision')).status).toBe(409);
    expect(await read(queue)).toMatchObject({ total: total - 1 });

    const resolved = await read(path);

    expect(resolved).not.toHaveProperty('paymentId');
    expect(resolved).toMatchObject({
      status: 'RECONCILED',
      reason: 'MISSING_CODE',
      reconciliation: { action: 'RESOLVED', actorUserId, reason },
    });
    expect(await read<Payment>(`payments/${qr.paymentId}`)).toMatchObject({
      status: 'PENDING',
    });
    expect(await read<Booking>(`bookings/${order.id}`)).toMatchObject({
      status: 'pending',
      paymentStatus: 'unpaid',
      paidVnd: 0,
      remainingVnd: 21_700_000,
    });
    expect(await seats(order.departureId)).toMatchObject({
      heldSeats: 4,
      confirmedSeats: 0,
      remainingSeats: 6,
    });
  });

  it('matches an uncoded bank receipt once and keeps the private reason in the booking payment history', async () => {
    const order = await makeOrder();
    const { paymentId, paymentCode, amount } = (await (
      await create(order.id)
    ).json()) as Payment;
    const paidAt = new Date().toISOString();
    const queue =
      'payments/transactions?status=RECONCILIATION_REQUIRED&search=SB1800&sortBy=amount&sortOrder=desc';

    await transfer(bank.base, secret, 18001, 'Travel', amount, paidAt);
    await transfer(bank.base, secret, 18002, 'Travel', amount - 1);

    const { transactions, total } = await read<ListTransactionsResponse>(queue);
    const [{ transactionId }, { transactionId: wrongAmount }] = transactions;
    const actors = [
      randomBytes(12).toString('hex'),
      randomBytes(12).toString('hex'),
    ];
    const reason = 'Customer provided bank statement';
    const confirm = (
      id: string,
      actor = actors[0],
      message = reason,
      permission = 'payment.reconcile',
    ) =>
      fetch(bank.base + '/payments/transactions/' + id + '/confirm', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + bank.transactionToken(permission, actor),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ paymentId, reason: message }),
      });

    expect(total).toBe(2);
    expect(
      (await confirm(transactionId, actors[0], reason, 'payment.create'))
        .status,
    ).toBe(403);
    expect((await confirm(transactionId, actors[0], '  ')).status).toBe(400);
    expect((await confirm(wrongAmount)).status).toBe(409);
    expect(await read(queue)).toMatchObject({ total: 2 });
    expect(await read(`payments/bookings/${order.id}`)).toMatchObject({
      paidVnd: 0,
      pendingVnd: amount,
    });

    const results = await Promise.all(
      actors.map((actor) => confirm(transactionId, actor)),
    );
    const actorUserId = actors[results.findIndex((item) => item.ok)];

    expect(results.map((item) => item.status).sort()).toEqual([200, 409]);
    expect(await read(queue)).toMatchObject({
      total: 1,
      transactions: [{ transactionId: wrongAmount }],
    });
    expect(await read(`payments/transactions/${transactionId}`)).toMatchObject({
      paymentId,
      paymentCode,
      bookingCode: order.code,
      status: 'RECONCILED',
      reason: 'MISSING_CODE',
      reconciliation: {
        action: 'CONFIRMED',
        actorUserId,
        performedAt: expect.any(String),
        reason,
      },
    });
    expect(await read(`payments?search=${paymentCode}`)).toMatchObject({
      payments: [{ paymentId, status: 'SUCCEEDED', paidAt }],
    });

    await waitForKafka(
      async () =>
        (await read<Booking>(`bookings/${order.id}`)).status === 'confirmed',
    );
    await transfer(bank.base, secret, 18003, 'Travel', amount);
    const duplicate = await read<ListTransactionsResponse>(
      'payments/transactions?search=SB18003',
    );

    expect(
      (await confirm(duplicate.transactions[0].transactionId)).status,
    ).toBe(409);
    expect(await read(`bookings/${order.id}`)).toMatchObject({
      paidVnd: amount,
      remainingVnd: 0,
      paymentStatus: 'paid',
    });
    expect(await read(`payments/${paymentId}/activity`)).toMatchObject({
      transactions: [{ transactionId }],
      history: [
        { action: 'CREATED' },
        { action: 'SUCCEEDED', actorUserId, reason },
      ],
    });

    if (audit) {
      const { transactions, history } = await read<PaymentActivity>(
        `payments/${paymentId}/activity`,
      );
      const actor = { type: 'staff', userId: actorUserId };
      const [linked] = await events(transactionId, 2);
      expect(linked).toMatchObject({
        action: 'transaction.reconcile',
        actor,
        occurredAt: transactions[0].reconciliation?.performedAt,
      });
      const [success] = await events(paymentCode, 2);
      expect(success).toMatchObject({
        action: 'payment.succeed',
        actor,
        processId: linked.processId,
        occurredAt: history[1].performedAt,
      });
      expect(success.occurredAt).toBe(linked.occurredAt);
    }
  });

  it('searches private booking contacts and sorts filtered requests before pagination', async () => {
    const make = async (
      name: string,
      amount: number,
      expiresInMinutes: number,
    ) => {
      const order = await booking.create({
        ...booking.body,
        name,
        email: 'lookup@example.com',
        phoneNumber: '0987654321',
        departureId: await booking.departure(10, '2030-01-12', 5_900_000),
        discountVnd: 21_700_000 - amount,
        discountReason: 'Discount',
      });

      expect(order.status).toBe(201);

      const { id, code } = (await order.json()) as Booking;
      const response = await create(
        id,
        { amount, expiresInMinutes },
        { 'x-test-actor': name },
      );

      expect(response.status).toBe(201);

      const request = (await response.json()) as Payment;

      expect(request.bookingCode).toBe(code);

      return { ...request, bookingCode: code };
    };
    const smaller = await make('Anna Lookup', 9_000_000, 15);
    const larger = await make('Zoe Lookup', 20_000_000, 30);
    const list = async (filters: Record<string, string>) => {
      const response = await fetch(
        `${base}/payments?${new URLSearchParams(filters)}`,
      );

      expect(response.status).toBe(200);

      return response.json() as Promise<{ payments: Payment[]; total: number }>;
    };
    const day = (date: string) =>
      new Date(Date.parse(date) + 7 * 3600000).toISOString().slice(0, 10);
    const filters = {
      search: 'LOOKUP',
      status: 'PENDING',
      method: 'transfer',
      paymentType: 'full',
      createdFrom: day(smaller.createdAt),
      createdTo: day(larger.createdAt),
      expiresFrom: day(smaller.expiresAt),
      expiresTo: day(larger.expiresAt),
      limit: '1',
    };

    await expect(list(filters)).resolves.toMatchObject({
      payments: [{ paymentId: larger.paymentId, method: 'transfer' }],
      total: 2,
    });

    const lastCode =
      smaller.paymentCode > larger.paymentCode ? smaller : larger;
    const firstCode = lastCode === smaller ? larger : smaller;

    for (const sortBy of [
      'amount',
      'customerName',
      'createdAt',
      'expiresAt',
      'createdBy',
      'paymentCode',
      'paymentType',
      'method',
      'status',
      'paidAt',
    ]) {
      for (const sortOrder of ['asc', 'desc']) {
        const result = await list({ ...filters, sortBy, sortOrder, page: '2' });

        expect(result.total).toBe(2);
        expect(result.payments).toHaveLength(1);

        if (sortBy === 'paymentCode') {
          expect(result.payments[0].paymentId).toBe(
            sortOrder === 'asc' ? lastCode.paymentId : firstCode.paymentId,
          );
        } else if (
          !['paymentType', 'method', 'status', 'paidAt'].includes(sortBy)
        ) {
          expect(result.payments[0].paymentId).toBe(
            sortOrder === 'asc' ? larger.paymentId : smaller.paymentId,
          );
        }
      }
    }

    for (const search of [
      smaller.bookingCode,
      smaller.paymentCode,
      'ANNA',
      '0987654321',
      'lookup@example.com',
    ]) {
      const { payments } = await list({
        search,
        sortBy: 'amount',
        sortOrder: 'asc',
      });

      expect(payments[0].paymentId).toBe(smaller.paymentId);
      expect(JSON.stringify(payments)).not.toMatch(
        /0987654321|lookup@example.com/,
      );
    }

    for (const exclude of [
      { method: 'cash' },
      { status: 'EXPIRED' },
      { paymentType: 'deposit' },
      { createdTo: '2000-01-01', createdFrom: '2000-01-01' },
      { expiresFrom: '2099-01-01', expiresTo: '2099-01-01' },
    ]) {
      await expect(list({ ...filters, ...exclude })).resolves.toEqual({
        payments: [],
        total: 0,
      });
    }

    for (const invalid of [
      'sortBy=customerPhone',
      'sortOrder=sideways',
      'method=card',
      'paymentType=other',
      'status=OPEN',
      'createdTo=2026-02-30',
      'expiresFrom=2026-12-10&expiresTo=2026-12-09',
    ]) {
      expect((await fetch(`${base}/payments?${invalid}`)).status).toBe(400);
    }
  }, 20_000);

  it('looks up linked receipts by contact or identifier without returning contact details', async () => {
    const response = await booking.create({
      ...booking.body,
      name: 'An Receipt',
      email: 'find.receipt@example.com',
      phoneNumber: '0987451236',
      departureId: await booking.departure(10, '2030-01-12', 5_900_000),
    });
    const order = (await response.json()) as Booking;
    const qr = (await (await create(order.id)).json()) as Payment;
    const list = (search: string) =>
      read<ListTransactionsResponse>(
        `payments/transactions?${new URLSearchParams({ search })}`,
      );

    await transfer(bank.base, secret, 9021, qr.paymentCode, 1900000);
    await transfer(bank.base, secret, 9022, qr.paymentCode);

    const { transactions } = await list(qr.paymentCode);

    expect(transactions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ amount: 1900000, reason: 'UNDERPAID' }),
        expect.objectContaining({
          paymentId: qr.paymentId,
          amount: 21700000,
          method: 'transfer',
        }),
      ]),
    );

    const matched = transactions.find(
      (item) => item.paymentId === qr.paymentId,
    );

    if (!matched) {
      throw new Error('Expected the full transfer to match the payment');
    }

    for (const search of [
      matched.transactionId,
      order.code,
      'AN RECEIPT',
      '0987451236',
      'find.receipt@example.com',
      'sb9022',
    ]) {
      const results = await list(search);
      expect(results.transactions).toContainEqual(matched);
      expect(JSON.stringify(results)).not.toMatch(
        /0987451236|find.receipt@example.com/,
      );
    }
  });

  it('locates unlinked transfers by content and sorts filtered receipts before pagination', async () => {
    const path = 'payments/transactions';
    const list = (filters: Record<string, string>) =>
      read<ListTransactionsResponse>(`${path}?${new URLSearchParams(filters)}`);

    await transfer(
      bank.base,
      secret,
      9010,
      'Receipt check',
      5000000,
      '2026-12-30T16:59:59Z',
    );
    await transfer(
      bank.base,
      secret,
      9011,
      'Receipt check',
      9000000,
      '2026-12-30T17:00:00Z',
    );
    await transfer(
      bank.base,
      secret,
      9012,
      'Receipt check',
      20000000,
      '2026-12-31T16:59:59Z',
    );
    await transfer(
      bank.base,
      secret,
      9013,
      'Receipt check',
      7000000,
      '2026-12-31T17:00:00Z',
    );

    const filters = {
      search: 'RECEIPT check',
      status: 'RECONCILIATION_REQUIRED',
      method: 'transfer',
      occurredFrom: '2026-12-31',
      occurredTo: '2026-12-31',
    };
    const { transactions, total } = await list(filters);

    expect(total).toBe(2);
    expect(transactions).toMatchObject([
      { referenceCode: 'SB9012', amount: 20000000, reason: 'MISSING_CODE' },
      { referenceCode: 'SB9011', amount: 9000000, reason: 'MISSING_CODE' },
    ]);
    expect(transactions[0]).not.toHaveProperty('paymentId');

    for (const sortBy of [
      'transactionId',
      'paymentCode',
      'customerName',
      'method',
      'amount',
      'occurredAt',
      'status',
      'bankCode',
      'referenceCode',
      'collectedBy',
    ]) {
      for (const sortOrder of ['asc', 'desc']) {
        const result = await list({
          ...filters,
          sortBy,
          sortOrder,
          limit: '1',
          page: '2',
        });
        const [higher, lower] =
          transactions[0].transactionId > transactions[1].transactionId
            ? transactions
            : [transactions[1], transactions[0]];
        const expected = ['amount', 'occurredAt', 'referenceCode'].includes(
          sortBy,
        )
          ? transactions[sortOrder === 'asc' ? 0 : 1]
          : sortBy === 'transactionId' && sortOrder === 'asc'
            ? higher
            : lower;

        expect(result).toEqual({ total: 2, transactions: [expected] });
      }
    }

    for (const exclude of [
      { method: 'cash' },
      { status: 'MATCHED' },
      { search: 'unrelated' },
    ]) {
      await expect(list({ ...filters, ...exclude })).resolves.toEqual({
        transactions: [],
        total: 0,
      });
    }

    for (const invalid of [
      'sortBy=customerPhone',
      'sortOrder=sideways',
      'method=card',
      'status=OPEN',
      'occurredFrom=2026-02-30',
      'occurredFrom=2026-12-10&occurredTo=2026-12-09',
    ]) {
      expect((await fetch(`${base}/${path}?${invalid}`)).status).toBe(400);
    }

    expect(
      (
        await fetch(`${base}/${path}`, {
          headers: { 'x-test-deny': 'payment.read' },
        })
      ).status,
    ).toBe(403);
  });

  it('serves the exact transfer QR for viewing and download through the authenticated route', async () => {
    const order = (await (await booking.create()).json()) as Booking;
    const qr = (await (await create(order.id)).json()) as Payment;
    const get = globalThis.fetch;
    const image = new Uint8Array([137, 80, 78, 71]);
    const provider = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) => {
        const url = new URL(String(input));

        expect(url.origin + url.pathname).toBe('https://vietqr.app/img');
        expect(Object.fromEntries(url.searchParams)).toEqual({
          bank: 'Vietcombank',
          acc: '0012345678',
          amount: '21700000',
          des: qr.paymentCode,
        });

        return new Response(image, {
          headers: { 'Content-Type': 'image/png' },
        });
      });

    try {
      const result = await get(`${base}/payments/${qr.paymentId}/qr`);

      expect(result.status).toBe(200);
      expect(result.headers.get('content-type')).toContain('image/png');
      expect(new Uint8Array(await result.arrayBuffer())).toEqual(image);
    } finally {
      provider.mockRestore();
    }
  });

  it('confirms seats only after the exact deposit arrives and keeps the balance due', async () => {
    const departureId = await booking.departure(10, '2030-01-12', 5_900_000);
    const result = await booking.create({
      ...booking.body,
      departureId,
      discountVnd: 11_700_000,
      discountReason: 'Group rate',
    });

    expect(result.status).toBe(201);

    const order = (await result.json()) as Booking;
    const deposit = { paymentType: 'deposit', amount: 3_000_000 };
    const response = await create(order.id, deposit);

    expect(response.status).toBe(201);

    const qr = (await response.json()) as Payment;

    expect(qr).toMatchObject({ ...deposit, status: 'PENDING' });
    expect(await read(`payments/bookings/${order.id}`)).toMatchObject({
      totalVnd: 10_000_000,
      paidVnd: 0,
      pendingVnd: 3_000_000,
      remainingVnd: 10_000_000,
    });

    await transfer(bank.base, secret, 6001, qr.paymentCode, 2_999_999);

    expect(
      await read(`bookings?departureId=${departureId}&paymentStatus=unpaid`),
    ).toMatchObject({
      total: 1,
      items: [{ id: order.id, paidVnd: 0, remainingVnd: 10_000_000 }],
    });
    expect(await read(`bookings/${order.id}`)).toMatchObject({
      status: 'pending',
      paymentStatus: 'unpaid',
      paidVnd: 0,
    });
    expect(await seats(departureId)).toMatchObject({
      heldSeats: 4,
      confirmedSeats: 0,
    });

    await transfer(bank.base, secret, 6002, qr.paymentCode, 3_000_000);
    await waitForKafka(
      async () =>
        (await read<Booking>(`bookings/${order.id}`)).paidVnd === 3_000_000,
    );

    expect(await read(`bookings/${order.id}`)).toMatchObject({
      status: 'confirmed',
      confirmedBy: 'system',
      paymentStatus: 'partial',
      paidVnd: 3_000_000,
      remainingVnd: 7_000_000,
    });
    expect(await seats(departureId)).toMatchObject({
      heldSeats: 0,
      confirmedSeats: 4,
    });
    expect((await create(order.id, deposit)).status).toBe(409);
  }, 20_000);

  it('collects two supplements only after the deposit and settles each amount once', async () => {
    const result = await booking.create({
      ...booking.body,
      departureId: await booking.departure(10, '2030-01-12', 5_900_000),
      discountVnd: 11_700_000,
      discountReason: 'Group rate',
    });
    const { id } = (await result.json()) as Booking;
    const supplement = { paymentType: 'supplement', amount: 2_000_000 };

    expect((await create(id, supplement)).status).toBe(409);

    const payments: Payment[] = [];

    for (const [paymentType, amount, remainingVnd] of [
      ['deposit', 3_000_000, 7_000_000],
      ['supplement', 2_000_000, 5_000_000],
      ['supplement', 5_000_000, 0],
    ] as const) {
      const request = await create(id, { paymentType, amount });

      expect(request.status).toBe(201);

      const qr = (await request.json()) as Payment;

      expect(qr).toMatchObject({ paymentType, amount });
      payments.push(qr);
      await transfer(
        bank.base,
        secret,
        7000 + payments.length,
        qr.paymentCode,
        amount,
      );
      await waitForKafka(
        async () =>
          (await read<Booking>(`bookings/${id}`)).remainingVnd === remainingVnd,
      );
      expect(await read(`bookings/${id}`)).toMatchObject({
        status: 'confirmed',
        paymentStatus: remainingVnd ? 'partial' : 'paid',
        remainingVnd,
      });
    }

    const settled = await read<Booking>(`bookings/${id}`);

    expect(
      await read(
        `bookings?departureId=${settled.departureId}&paymentStatus=paid`,
      ),
    ).toMatchObject({
      total: 1,
      items: [settled],
    });
    expect(new Set(payments.map((payment) => payment.collectionId)).size).toBe(
      3,
    );
    expect((await create(id, supplement)).status).toBe(409);
  });

  it('filters confirmed bookings by payment status before sorting and paging', async () => {
    const departureId = await booking.departure(20, '2030-01-12', 5_900_000);
    const reserve = async (discountVnd = 11_700_000) => {
      const response = await booking.create({
        ...booking.body,
        departureId,
        discountVnd,
        discountReason: 'Group rate',
      });

      expect(response.status).toBe(201);

      return response.json() as Promise<Booking>;
    };
    const first = await reserve();
    const second = await reserve();
    const cancelled = await reserve();
    const free = await reserve(21_700_000);
    const deposit = { paymentType: 'deposit', amount: 3_000_000 };

    for (const { id } of [first, second, cancelled]) {
      expect((await cash(id, deposit)).status).toBe(201);
      await waitForKafka(
        async () =>
          (await read<Booking>(`bookings/${id}`)).paidVnd === 3_000_000,
      );
    }

    expect((await cancelOrder(cancelled.id, 3_000_000)).status).toBe(201);

    const query = `bookings?departureId=${departureId}&status=confirmed&limit=1`;

    for (const [page, id] of [
      [1, first.id],
      [2, second.id],
    ] as const) {
      expect(
        await read(
          `${query}&paymentStatus=partial&sortBy=code&sortOrder=asc&page=${page}`,
        ),
      ).toMatchObject({
        total: 2,
        items: [
          {
            id,
            paymentStatus: 'partial',
            paidVnd: 3_000_000,
            remainingVnd: 7_000_000,
          },
        ],
      });
    }

    expect(await read(`${query}&paymentStatus=not_required`)).toMatchObject({
      total: 1,
      items: [{ id: free.id, paymentStatus: 'not_required' }],
    });

    for (const [direction, id] of [
      ['asc', free.id],
      ['desc', second.id],
    ] as const) {
      expect(
        await read(`${query}&sortBy=paymentStatus&sortOrder=${direction}`),
      ).toMatchObject({
        total: 3,
        items: [{ id }],
      });
    }

    expect((await fetch(`${base}/bookings?paymentStatus=pending`)).status).toBe(
      400,
    );
  });

  it('requires both payment read grants to filter or sort bookings by payment status', async () => {
    for (const deny of ['payment.read', 'UI:dashboard/payments']) {
      const headers = { 'x-test-deny': deny };
      const departureId = await booking.departure();
      const created = await booking.create(
        { ...booking.body, departureId },
        headers,
      );

      expect(created.status).toBe(201);

      const order = (await created.json()) as Booking;
      const confirmed = await fetch(`${base}/bookings/${order.id}/confirm`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: '{}',
      });

      expect(confirmed.status).toBe(201);

      const list = await fetch(`${base}/bookings?departureId=${departureId}`, {
        headers,
      });
      const detail = await fetch(`${base}/bookings/${order.id}`, { headers });
      const history = await fetch(`${base}/bookings/${order.id}/history`, {
        headers,
      });

      for (const result of [list, detail, history]) {
        expect(result.status).toBe(200);
      }

      const bookings = await list.json();
      const snapshots = (await history.json()) as BookingHistoryList;

      expect(bookings).toMatchObject({ items: [{ id: order.id }] });
      expect(snapshots.items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ action: 'created' }),
          expect.objectContaining({ action: 'confirmed' }),
        ]),
      );

      for (const value of [
        order,
        await confirmed.json(),
        bookings,
        await detail.json(),
        snapshots,
      ]) {
        expect(JSON.stringify(value)).not.toMatch(
          /paidVnd|remainingVnd|paymentStatus/,
        );
      }

      for (const query of ['paymentStatus=partial', 'sortBy=paymentStatus']) {
        const result = await fetch(`${base}/bookings?${query}`, { headers });

        expect(result.status).toBe(403);
      }

      expect(
        (await fetch(`${base}/bookings?status=confirmed`, { headers })).status,
      ).toBe(200);
    }
  });

  it('limits concurrent supplements to the unpaid balance less pending requests', async () => {
    const result = await booking.create({
      ...booking.body,
      departureId: await booking.departure(10, '2030-01-12', 5_900_000),
      discountVnd: 11_700_000,
      discountReason: 'Group rate',
    });
    const { id } = (await result.json()) as Booking;
    const deposit = await create(id, {
      paymentType: 'deposit',
      amount: 3_000_000,
    });
    const qr = (await deposit.json()) as Payment;
    const path = `payments/bookings/${id}`;

    await transfer(bank.base, secret, 7004, qr.paymentCode, qr.amount);

    const first = { paymentType: 'supplement', amount: 2_000_000 };
    const headers = { 'Idempotency-Key': randomUUID() };
    const pending = await create(id, first, headers);

    expect(pending.status).toBe(201);
    expect(await (await create(id, first, headers)).json()).toEqual(
      await pending.json(),
    );
    expect(await read(path)).toMatchObject({
      paidVnd: 3_000_000,
      pendingVnd: 2_000_000,
      remainingVnd: 7_000_000,
    });
    expect(
      (await create(id, { paymentType: 'full', amount: 7_000_000 })).status,
    ).toBe(409);
    expect((await create(id, { ...first, amount: 5_000_001 })).status).toBe(
      409,
    );

    const responses = await Promise.all(
      ['staff-a', 'staff-b'].map((actor) =>
        create(id, { ...first, amount: 5_000_000 }, { 'x-test-actor': actor }),
      ),
    );

    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(await read(path)).toMatchObject({
      paidVnd: 3_000_000,
      pendingVnd: 7_000_000,
      remainingVnd: 7_000_000,
    });
    expect(await read(`${path}/requests`)).toMatchObject({ total: 3 });
  });

  it('cancels only the newest excess QR after a reduction and keeps the settled deposit', async () => {
    const result = await booking.create({
      ...booking.body,
      departureId: await booking.departure(10, '2030-01-12', 5_900_000),
      discountVnd: 12_700_000,
      discountReason: 'Group rate',
    });
    const { id, code, departureId } = (await result.json()) as Booking;
    const issue = async (amount: number, paymentType = 'supplement') => {
      const response = await create(id, { paymentType, amount });

      expect(response.status).toBe(201);

      return response.json() as Promise<Payment>;
    };
    const adjust = (discountVnd: number) =>
      fetch(`${base}/bookings/${id}/adjust-price`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ discountVnd, discountReason: 'Revised rate' }),
      });
    const deposit = await issue(3_000_000, 'deposit');

    await transfer(
      bank.base,
      secret,
      21001,
      deposit.paymentCode,
      deposit.amount,
    );
    await waitForKafka(
      async () => (await read<Booking>(`bookings/${id}`)).paidVnd === 3_000_000,
    );

    const first = await issue(4_000_000);
    const last = await issue(2_000_000);

    expect((await adjust(13_700_000)).status).toBe(201);
    expect(await read(`payments/bookings/${id}`)).toMatchObject({
      pendingVnd: 4_000_000,
      remainingVnd: 5_000_000,
    });
    expect(await read(`payments/${first.paymentId}`)).toMatchObject({
      status: 'PENDING',
    });
    expect((await reissue(last)).status).toBe(409);

    await transfer(bank.base, secret, 21002, last.paymentCode, last.amount);
    expect(await read(`payments/${last.paymentId}/activity`)).toMatchObject({
      transactions: [
        { status: 'RECONCILIATION_REQUIRED', reason: 'CANCELLED' },
      ],
      history: [
        { action: 'CREATED' },
        { action: 'CANCELLED', reason: 'BOOKING_TOTAL_REDUCED' },
      ],
    });

    const extra = await issue(1_000_000);
    expect((await adjust(19_700_000)).status).toBe(201);

    if (audit) {
      const processId = await checkCancellation(first, 'BOOKING_TOTAL_REDUCED');
      expect(await checkCancellation(extra, 'BOOKING_TOTAL_REDUCED')).toBe(
        processId,
      );
      const adjustment = (await events(code, 4)).find(
        (event) => event.processId === processId,
      );
      expect(adjustment).toMatchObject({
        action: 'booking.price',
        actor: { type: 'staff', userId: 'booking-staff' },
      });
    }

    expect(
      await read(`bookings?departureId=${departureId}&paymentStatus=overpaid`),
    ).toMatchObject({
      items: [{ id, paidVnd: 3_000_000, remainingVnd: 0 }],
    });
    expect(await read(`bookings/${id}`)).toMatchObject({
      status: 'confirmed',
      totalVnd: 2_000_000,
      paidVnd: 3_000_000,
      remainingVnd: 0,
      paymentStatus: 'overpaid',
    });
    expect(await read(`payments/bookings/${id}`)).toMatchObject({
      pendingVnd: 0,
    });
    expect(await read(`payments/${deposit.paymentId}`)).toMatchObject({
      status: 'SUCCEEDED',
    });
    expect((await adjust(11_700_000)).status).toBe(201);
    expect(await read(`bookings/${id}`)).toMatchObject({
      paymentStatus: 'partial',
      remainingVnd: 7_000_000,
    });
  });

  it('closes incompatible requests after changing trips or removing guests', async () => {
    const order = await makeOrder();
    const { id } = order;
    const old = await expiredQr(order);
    const path = `${base}/bookings/${id}`;
    const headers = { 'Content-Type': 'application/json' };
    const departureId = await booking.departure(10, '2030-01-14', 2_000_000);
    const move = await fetch(`${path}/change-departure`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ departureId }),
    });

    expect(move.status).toBe(201);
    await transfer(
      bank.base,
      secret,
      21003,
      old.paymentCode,
      old.amount,
      new Date(Date.parse(old.expiresAt) - 1).toISOString(),
    );
    expect(await read(`payments/${old.paymentId}/activity`)).toMatchObject({
      transactions: [
        { status: 'RECONCILIATION_REQUIRED', reason: 'CANCELLED' },
      ],
    });

    const pending = await create(id, { amount: 17_800_000 });

    expect(pending.status).toBe(201);

    const counts = await fetch(`${path}/counts`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ adultCount: 1, childCount: 1, infantCount: 1 }),
    });

    expect(counts.status).toBe(200);
    expect(await read(`payments/bookings/${id}`)).toMatchObject({
      remainingVnd: 9_900_000,
      paidVnd: 0,
      pendingVnd: 0,
    });
    expect((await create(id, { amount: 9_900_000 })).status).toBe(201);
  });

  it('checks the rounded deposit against the order total and pending amounts', async () => {
    const order = await makeOrder();
    const deposit = (amount: number) =>
      create(order.id, { paymentType: 'deposit', amount });

    for (const amount of [-1, 0, 0.49]) {
      expect((await deposit(amount)).status).toBe(400);
    }

    for (const amount of [21_699_999.5, 21_700_000, 21_700_001]) {
      expect((await deposit(amount)).status).toBe(409);
    }

    const accepted = await deposit(12_000_000.5);

    expect(accepted.status).toBe(201);
    expect(await accepted.json()).toMatchObject({ amount: 12_000_001 });
    expect((await deposit(10_000_000)).status).toBe(409);
    expect(await read(`payments/bookings/${order.id}`)).toMatchObject({
      depositPaid: false,
      pendingVnd: 12_000_001,
      remainingVnd: 21_700_000,
    });
  });

  it('lets one editor cancel a pending request without releasing seats or counting a later receipt', async () => {
    const order = await makeOrder();
    const qr = (await (await create(order.id)).json()) as Payment;
    const reason = 'Customer changed plans';
    const cancel = (message: string, headers = {}) =>
      fetch(`${base}/payments/${qr.paymentId}/cancel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-test-actor': 'editor',
          ...headers,
        },
        body: JSON.stringify({ reason: message }),
      });

    expect(
      (await cancel(reason, { 'x-test-deny': 'payment.cancel' })).status,
    ).toBe(403);
    expect((await cancel('   ')).status).toBe(400);

    const results = await Promise.all([cancel(reason), cancel(reason)]);

    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await read<Payment>(`payments/${qr.paymentId}`)).toMatchObject({
      status: 'CANCELLED',
    });

    await transfer(bank.base, secret, 5011, qr.paymentCode);

    expect(await read(`payments/${qr.paymentId}/activity`)).toMatchObject({
      transactions: [
        { status: 'RECONCILIATION_REQUIRED', reason: 'CANCELLED' },
      ],
      history: [
        { action: 'CREATED' },
        {
          action: 'CANCELLED',
          actorUserId: 'editor',
          performedAt: expect.any(String),
          reason,
        },
      ],
    });
    expect(await read(`payments/bookings/${order.id}`)).toMatchObject({
      pendingVnd: 0,
      paidVnd: 0,
      remainingVnd: 21_700_000,
    });
    expect(await read<Booking>(`bookings/${order.id}`)).toMatchObject({
      status: 'pending',
    });
    expect(await seats(order.departureId)).toMatchObject({
      heldSeats: 4,
      confirmedSeats: 0,
    });

    if (audit) {
      await checkCancellation(qr, 'CALLER_REQUEST', 'editor');
    }

    expect((await create(order.id)).status).toBe(201);
  });

  it('bulk cancels only requests still pending after a transfer and records each staff decision', async () => {
    const requests: Payment[] = [];

    for (let index = 0; index < 3; index++) {
      const order = await makeOrder();
      const response = await create(order.id);

      expect(response.status).toBe(201);
      requests.push((await response.json()) as Payment);
    }

    const [first, paid, last] = requests;
    const paymentIds = requests.map(({ paymentId }) => paymentId);
    const reason = 'Changed collection instructions';
    const cancel = (message: string, headers = {}) =>
      fetch(`${base}/payments/bulk-cancel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-test-actor': 'editor',
          ...headers,
        },
        body: JSON.stringify({ paymentIds, reason: message }),
      });

    expect(
      (await cancel(reason, { 'x-test-deny': 'payment.cancel' })).status,
    ).toBe(403);
    expect((await cancel('   ')).status).toBe(400);

    await transfer(bank.base, secret, 5012, paid.paymentCode);

    const response = await cancel(`  ${reason}  `);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      results: [
        { paymentId: first.paymentId, cancelled: true },
        { paymentId: paid.paymentId, cancelled: false },
        { paymentId: last.paymentId, cancelled: true },
      ],
    });

    for (const { paymentId } of [first, last]) {
      expect(await read(`payments/${paymentId}`)).toMatchObject({
        status: 'CANCELLED',
      });
      expect(await read(`payments/${paymentId}/activity`)).toMatchObject({
        history: [
          { action: 'CREATED' },
          { action: 'CANCELLED', actorUserId: 'editor', reason },
        ],
      });
    }

    expect(await read(`payments/${paid.paymentId}`)).toMatchObject({
      status: 'SUCCEEDED',
    });

    if (audit) {
      const processId = await checkCancellation(
        first,
        'CALLER_REQUEST',
        'editor',
      );
      expect(await checkCancellation(last, 'CALLER_REQUEST', 'editor')).toBe(
        processId,
      );
      expect(await events(paid.paymentCode, 2)).toMatchObject([
        { action: 'payment.succeed', actor: { type: 'system' } },
        { action: 'payment.create' },
      ]);
    }
  });

  function reissue(qr: Payment, headers = {}) {
    return fetch(`${base}/payments/${qr.paymentId}/reissue`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': randomUUID(),
        ...headers,
      },
      body: JSON.stringify({ expiresInMinutes: 10 }),
    });
  }

  async function expiredQr(order: Booking) {
    issuedAt = new Date(Date.now() - 120_000);

    try {
      const response = await create(order.id, { expiresInMinutes: 1 });

      expect(response.status).toBe(201);

      return (await response.json()) as Payment;
    } finally {
      issuedAt = undefined;
    }
  }

  it('reissues one expired QR under the create grant, then honors a bank transfer at the old deadline', async () => {
    const order = await makeOrder();
    const old = await expiredQr(order);
    const key = { 'Idempotency-Key': randomUUID() };

    expect(await read(`payments/${old.paymentId}`)).toMatchObject({
      status: 'EXPIRED',
      canReissue: true,
    });
    expect(await seats(order.departureId)).toMatchObject({ heldSeats: 4 });
    expect((await reissue(old, { 'x-test-reader': 'yes' })).status).toBe(403);

    const response = await reissue(old, key);

    expect(response.status).toBe(201);

    const qr = (await response.json()) as Payment;

    expect(qr).toMatchObject({
      collectionId: old.collectionId,
      amount: old.amount,
      status: 'PENDING',
    });
    expect(qr.paymentCode).not.toBe(old.paymentCode);
    expect(await (await reissue(old, key)).json()).toEqual(qr);
    expect((await reissue(old)).status).toBe(409);
    expect(await read(`payments/bookings/${order.id}`)).toMatchObject({
      pendingVnd: old.amount,
    });

    await transfer(
      bank.base,
      secret,
      13001,
      old.paymentCode,
      old.amount,
      old.expiresAt,
    );
    await waitForKafka(
      async () =>
        (await read<Booking>(`bookings/${order.id}`)).paidVnd === old.amount,
    );

    expect(await read(`payments/${qr.paymentId}`)).toMatchObject({
      status: 'CANCELLED',
    });
    expect(await read(`payments/${old.paymentId}/activity`)).toMatchObject({
      history: expect.arrayContaining([
        expect.objectContaining({
          action: 'CREATED',
          paymentCode: old.paymentCode,
        }),
        expect.objectContaining({
          action: 'REISSUED',
          paymentCode: qr.paymentCode,
          actorUserId: 'booking-staff',
        }),
        expect.objectContaining({
          action: 'SUCCEEDED',
          paymentCode: old.paymentCode,
        }),
        expect.objectContaining({
          action: 'CANCELLED',
          paymentCode: qr.paymentCode,
        }),
      ]),
    });

    if (audit) {
      const { history } = await read<PaymentActivity>(
        `payments/${old.paymentId}/activity`,
      );
      const original = await events(old.paymentCode, 3);
      const replacement = await events(qr.paymentCode, 2);
      const expiry = history.find((entry) => entry.action === 'EXPIRED');
      expect(
        original.find((event) => event.action === 'payment.expire'),
      ).toMatchObject({
        actor: { type: 'system' },
        occurredAt: expiry?.performedAt,
      });
      expect(
        replacement.find((event) => event.action === 'payment.reissue'),
      ).toMatchObject({
        actor: { type: 'staff', userId: 'booking-staff' },
        occurredAt: qr.createdAt,
      });
      expect(await checkCancellation(qr, 'COLLECTION_PAID')).toBe(
        original.find((event) => event.action === 'payment.succeed')?.processId,
      );
    }

    expect(await seats(order.departureId)).toMatchObject({
      heldSeats: 0,
      confirmedSeats: 4,
    });
  });

  it('reconciles the old transfer when the same collection already settled or the deadline passed', async () => {
    const order = await makeOrder();
    const old = await expiredQr(order);
    const qr = (await (await reissue(old)).json()) as Payment;
    const deadline = Date.parse(old.expiresAt);

    await transfer(
      bank.base,
      secret,
      13002,
      old.paymentCode,
      old.amount,
      new Date(deadline + 1).toISOString(),
    );
    expect(await read(`payments/${qr.paymentId}`)).toMatchObject({
      status: 'PENDING',
    });

    await transfer(bank.base, secret, 13003, qr.paymentCode, qr.amount);
    await transfer(
      bank.base,
      secret,
      13004,
      old.paymentCode,
      old.amount,
      new Date(deadline - 1).toISOString(),
    );
    expect(await read(`payments/${old.paymentId}/activity`)).toMatchObject({
      transactions: expect.arrayContaining([
        expect.objectContaining({
          status: 'RECONCILIATION_REQUIRED',
          reason: 'EXPIRED',
          referenceCode: 'SB13002',
        }),
        expect.objectContaining({
          status: 'RECONCILIATION_REQUIRED',
          reason: 'ALREADY_PAID',
          referenceCode: 'SB13004',
        }),
      ]),
    });
    expect(await read(`payments/bookings/${order.id}`)).toMatchObject({
      paidVnd: old.amount,
      pendingVnd: 0,
    });
  });

  it('keeps an on-time receipt for review after a changed amount replaced the expired collection', async () => {
    const order = await makeOrder();
    const old = await expiredQr(order);
    const response = await create(order.id, {
      paymentType: 'deposit',
      amount: 3_000_000,
    });

    expect(response.status).toBe(201);
    expect((await reissue(old)).status).toBe(409);

    await transfer(
      bank.base,
      secret,
      13005,
      old.paymentCode,
      old.amount,
      new Date(Date.parse(old.expiresAt) - 1).toISOString(),
    );

    expect(await read(`payments/${old.paymentId}/activity`)).toMatchObject({
      transactions: [
        { status: 'RECONCILIATION_REQUIRED', reason: 'CANCELLED' },
      ],
    });
    expect(await read(`payments/bookings/${order.id}`)).toMatchObject({
      paidVnd: 0,
      pendingVnd: 3_000_000,
    });
  });

  it('closes obsolete full amounts and deposits equal to the revised total after changing trips', async () => {
    const original = now;
    now = new Date('2029-12-01T16:54:00Z');
    issuedAt = now;

    try {
      for (const [date, childPrice, paymentType, amount, reason] of [
        ['2029-12-02', 6_900_000, 'full', 21_700_000, 'HOLD_SHORTENED'],
        [
          '2030-01-14',
          6_900_000,
          'full',
          21_700_000,
          'BOOKING_TOTAL_INCREASED',
        ],
        [
          '2030-01-14',
          2_000_000,
          'deposit',
          17_800_000,
          'BOOKING_TOTAL_REDUCED',
        ],
      ] as const) {
        const order = await makeOrder();
        const old = (await (
          await create(order.id, { amount, paymentType })
        ).json()) as Payment;
        const departureId = await booking.departure(10, date, childPrice);
        const move = await fetch(
          `${base}/bookings/${order.id}/change-departure`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ departureId }),
          },
        );

        expect(move.status).toBe(201);

        const request = await read<Payment>(`payments/${old.paymentId}`);

        expect(request.status).toBe('CANCELLED');
        expect(request.canReissue).toBeFalsy();
        expect((await reissue(old)).status).toBe(409);

        const { history } = await read<PaymentActivity>(
          `payments/${old.paymentId}/activity`,
        );

        expect(history).toContainEqual(
          expect.objectContaining({ action: 'CANCELLED', reason }),
        );

        const replacement = await create(order.id, {
          amount: 15_800_000 + childPrice,
        });

        expect(replacement.status).toBe(201);
      }
    } finally {
      now = original;
      issuedAt = undefined;
    }
  });

  it('preserves the original QR on extension and allows reissue within a shortened hold after a departure change', async () => {
    const original = now;
    now = new Date('2029-12-01T16:54:00Z');
    issuedAt = now;

    try {
      const order = await makeOrder();
      const old = (await (await create(order.id)).json()) as Payment;
      const post = (path: string, body: object) =>
        fetch(`${base}/bookings/${order.id}/${path}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });

      expect(
        (
          await post('extend-hold', {
            holdExpiresAt: '2029-12-04T03:00:00.000Z',
          })
        ).status,
      ).toBe(201);
      expect(await read(`payments/${old.paymentId}`)).toMatchObject({
        status: 'PENDING',
        expiresAt: old.expiresAt,
      });

      const departureId = await booking.departure(10, '2029-12-02', 5_900_000);

      expect((await post('change-departure', { departureId })).status).toBe(
        201,
      );
      expect(await read(`payments/${old.paymentId}`)).toMatchObject({
        status: 'CANCELLED',
        canReissue: true,
      });
      expect(await (await reissue(old)).json()).toMatchObject({
        status: 'PENDING',
        collectionId: old.collectionId,
        expiresAt: '2029-12-01T16:59:00.000Z',
      });
    } finally {
      now = original;
      issuedAt = undefined;
    }
  });

  function cash(bookingId: string, fields = {}, headers = {}) {
    return fetch(`${base}/payments/cash`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': randomUUID(),
        ...headers,
      },
      body: JSON.stringify({
        bookingId,
        amount: 21_700_000,
        paymentType: 'full',
        occurredAt: now.toISOString(),
        ...fields,
      }),
    });
  }

  it('uses one booking balance for mixed-case UUIDs', async () => {
    const order = await makeOrder();
    const upper = order.id.toUpperCase();

    expect((await cash(upper)).status).toBe(201);
    expect((await cash(order.id)).status).toBe(409);

    for (const id of [upper, order.id]) {
      expect(await read(`payments/bookings/${id}`)).toMatchObject({
        id: order.id,
        paidVnd: order.totalVnd,
        remainingVnd: 0,
      });
      expect(await read(`payments/bookings/${id}/requests`)).toMatchObject({
        total: 1,
      });
    }
  });

  it('preserves an expired supplement when a separate installment fits the balance', async () => {
    const order = await makeOrder();

    expect(
      (await cash(order.id, { paymentType: 'deposit', amount: 3_000_000 }))
        .status,
    ).toBe(201);

    issuedAt = new Date(Date.now() - 120_000);
    const old = await create(order.id, {
      paymentType: 'supplement',
      amount: 2_000_000,
      expiresInMinutes: 1,
    });
    issuedAt = undefined;

    expect(old.status).toBe(201);
    const qr = (await old.json()) as Payment;

    expect(
      (await create(order.id, { paymentType: 'supplement', amount: 3_000_000 }))
        .status,
    ).toBe(201);
    expect((await reissue(qr)).status).toBe(201);
    expect(await read(`payments/bookings/${order.id}`)).toMatchObject({
      pendingVnd: 5_000_000,
      paidVnd: 3_000_000,
    });
  });

  it('accepts a corrected receipt time after rejecting an invalid cash attempt', async () => {
    const order = await makeOrder();
    const headers = { 'Idempotency-Key': randomUUID() };
    const occurredAt = new Date(now.getTime() + 60_000).toISOString();

    expect((await cash(order.id, { occurredAt }, headers)).status).toBe(400);
    expect((await cash(order.id, {}, headers)).status).toBe(201);
    expect(await read(`payments/bookings/${order.id}/requests`)).toMatchObject({
      total: 1,
    });
  });

  it('requires the current paid amount and payment visibility before cancelling a paid booking', async () => {
    const order = await makeOrder();

    expect((await cash(order.id)).status).toBe(201);
    expect((await cancelOrder(order.id)).status).toBe(409);
    expect((await cancelOrder(order.id, 0)).status).toBe(409);

    for (const grant of ['payment.read', 'UI:dashboard/payments']) {
      expect(
        (await cancelOrder(order.id, order.totalVnd, { 'x-test-deny': grant }))
          .status,
      ).toBe(403);
    }

    expect((await cancelOrder(order.id, order.totalVnd)).status).toBe(201);
  });

  it('records a cash deposit once after response loss and settles the balance without confirming seats twice', async () => {
    const order = await makeOrder();
    const headers = {
      'Idempotency-Key': randomUUID(),
      'x-test-deny': 'payment.create',
      'x-test-actor': 'cashier',
    };
    const fields = {
      paymentType: 'deposit',
      amount: 3_000_000,
      note: 'Front desk',
      occurredAt: order.createdAt,
    };

    await expect(
      cash(order.id, fields, { ...headers, 'x-test-drop-response': 'yes' }),
    ).rejects.toThrow();
    const retry = await cash(order.id, fields, headers);

    expect(retry.status).toBe(201);

    const receipt = (await retry.json()) as Payment;

    expect(receipt).toMatchObject({
      method: 'cash',
      createdBy: 'cashier',
      amount: 3_000_000,
      paymentType: 'deposit',
      status: 'SUCCEEDED',
    });
    expect(receipt.bankTransfer).toBeUndefined();
    expect(await read(`payments/${receipt.paymentId}/activity`)).toMatchObject({
      transactions: [
        {
          method: 'cash',
          collectedBy: 'cashier',
          occurredAt: order.createdAt,
          amount: 3_000_000,
          note: fields.note,
          status: 'MATCHED',
        },
      ],
      history: [
        { action: 'CREATED' },
        { action: 'SUCCEEDED', actorUserId: 'cashier' },
      ],
    });
    expect(
      (await cash(order.id, { ...fields, note: 'Changed' }, headers)).status,
    ).toBe(409);
    await waitForKafka(
      async () =>
        (await read<Booking>(`bookings/${order.id}`)).paidVnd === 3_000_000,
    );
    expect(await read(`bookings/${order.id}`)).toMatchObject({
      status: 'confirmed',
      paymentStatus: 'partial',
      remainingVnd: 18_700_000,
    });
    expect(
      (await cash(order.id, { paymentType: 'supplement', amount: 2_000_000 }))
        .status,
    ).toBe(201);
    expect((await cash(order.id, { amount: 16_700_000 })).status).toBe(201);
    await waitForKafka(
      async () =>
        (await read<Booking>(`bookings/${order.id}`)).paymentStatus === 'paid',
    );
    expect(await seats(order.departureId)).toMatchObject({
      heldSeats: 0,
      confirmedSeats: 4,
      remainingSeats: 6,
    });
    expect(
      await read(`payments/transactions?method=cash&search=${order.code}`),
    ).toMatchObject({ total: 3 });
  });

  it('rejects invalid or unauthorized cash receipts before changing the booking balance', async () => {
    const order = await makeOrder();
    const path = `payments/bookings/${order.id}`;
    const headers = { 'x-test-deny': 'payment.create' };

    expect(
      (await fetch(`${base}/payments/bookings/options`, { headers })).status,
    ).toBe(200);
    expect((await fetch(`${base}/${path}`, { headers })).status).toBe(200);
    expect(
      (
        await fetch(`${base}/payments/bookings/options`, {
          headers: { 'x-test-reader': 'yes' },
        })
      ).status,
    ).toBe(403);
    expect(
      (await cash(order.id, {}, { 'x-test-deny': 'payment.collect_cash' }))
        .status,
    ).toBe(403);
    expect((await cash(order.id, { amount: 0 })).status).toBe(400);
    expect((await cash(order.id, { paymentType: 'deposit' })).status).toBe(409);
    expect(
      (await cash(order.id, { paymentType: 'supplement', amount: 1 })).status,
    ).toBe(409);
    expect((await cash(order.id, { amount: 21_700_001 })).status).toBe(409);

    for (const occurredAt of [
      new Date(Date.parse(order.createdAt) - 1).toISOString(),
      new Date(now.getTime() + 1).toISOString(),
      '2025-13-04',
      'invalid',
    ]) {
      expect((await cash(order.id, { occurredAt })).status).toBe(400);
    }

    expect(await read(path)).toMatchObject({ paidVnd: 0, pendingVnd: 0 });
    expect(await read(`${path}/requests`)).toMatchObject({ total: 0 });
    expect(
      (await create(order.id, { paymentType: 'deposit', amount: 3_000_000 }))
        .status,
    ).toBe(201);
    expect((await cash(order.id)).status).toBe(409);
    expect(await read(path)).toMatchObject({
      paidVnd: 0,
      pendingVnd: 3_000_000,
    });
  });

  it('replaces a pending QR with one cash deposit and flags a replayed bank receipt once', async () => {
    const order = await makeOrder();
    const deposit = { paymentType: 'deposit', amount: 3_000_000 };
    const qr = (await (await create(order.id, deposit)).json()) as Payment;
    const fields = { ...deposit, replacePaymentId: qr.paymentId };
    const headers = {
      'x-test-actor': 'cashier',
      'Idempotency-Key': randomUUID(),
    };

    const response = await cash(order.id, fields, headers);

    expect(response.status).toBe(201);

    const receipt = (await response.json()) as Payment;

    expect(receipt).toMatchObject({
      collectionId: qr.collectionId,
      method: 'cash',
      status: 'SUCCEEDED',
    });
    expect(await (await cash(order.id, fields, headers)).json()).toMatchObject({
      paymentId: receipt.paymentId,
    });
    expect(await read(`payments/${qr.paymentId}`)).toMatchObject({
      status: 'CANCELLED',
    });

    const occurredAt = new Date().toISOString();

    for (let attempt = 0; attempt < 2; attempt++) {
      await transfer(
        bank.base,
        secret,
        5016,
        qr.paymentCode,
        deposit.amount,
        occurredAt,
      );
    }

    expect(await read(`payments/${qr.paymentId}/activity`)).toMatchObject({
      transactions: [
        { status: 'RECONCILIATION_REQUIRED', reason: 'CANCELLED' },
      ],
      history: [
        { action: 'CREATED', paymentCode: qr.paymentCode },
        {
          action: 'CANCELLED',
          actorUserId: 'cashier',
          reason: 'SWITCH_TO_CASH',
        },
        { action: 'CREATED', paymentCode: receipt.paymentCode },
        { action: 'SUCCEEDED', actorUserId: 'cashier' },
      ],
    });
    await waitForKafka(
      async () =>
        (await read<Booking>(`bookings/${order.id}`)).paidVnd ===
        deposit.amount,
    );
    expect(await read(`payments/bookings/${order.id}`)).toMatchObject({
      paidVnd: deposit.amount,
      pendingVnd: 0,
    });
    expect(await seats(order.departureId)).toMatchObject({
      heldSeats: 0,
      confirmedSeats: 4,
    });
  });

  it('requires both grants to replace a pending QR and preserves other collections when two cashiers compete', async () => {
    const order = await makeOrder();
    const supplement = { paymentType: 'supplement', amount: 9_350_000 };

    expect(
      (await cash(order.id, { paymentType: 'deposit', amount: 3_000_000 }))
        .status,
    ).toBe(201);

    const first = (await (
      await create(order.id, supplement)
    ).json()) as Payment;
    const second = (await (
      await create(order.id, supplement)
    ).json()) as Payment;
    const fields = { ...supplement, replacePaymentId: first.paymentId };

    for (const grant of ['payment.cancel', 'payment.collect_cash']) {
      expect(
        (await cash(order.id, fields, { 'x-test-deny': grant })).status,
      ).toBe(403);
    }

    expect((await cash(order.id, { ...fields, amount: 1 })).status).toBe(409);
    expect(await read(`payments/${first.paymentId}`)).toMatchObject({
      status: 'PENDING',
    });

    const results = await Promise.all(
      ['alice', 'bob'].map((actor) =>
        cash(order.id, fields, { 'x-test-actor': actor }),
      ),
    );

    expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(await read(`payments/${second.paymentId}`)).toMatchObject({
      status: 'PENDING',
    });
    expect(await read(`payments/bookings/${order.id}`)).toMatchObject({
      paidVnd: 12_350_000,
      pendingVnd: 9_350_000,
    });

    await transfer(
      bank.base,
      secret,
      5017,
      second.paymentCode,
      supplement.amount,
    );

    expect(
      (await cash(order.id, { ...fields, replacePaymentId: second.paymentId }))
        .status,
    ).toBe(409);
    expect(await read(`payments/${second.paymentId}`)).toMatchObject({
      status: 'SUCCEEDED',
    });
    expect(await read(`payments/bookings/${order.id}`)).toMatchObject({
      paidVnd: 21_700_000,
      pendingVnd: 0,
    });
  });

  it('voids a cash deposit once, preserves the confirmed seats and counts only the corrected receipt', async () => {
    const departureId = await booking.departure(10, '2030-01-12', 5_900_000);
    const result = await booking.create({
      ...booking.body,
      departureId,
      discountVnd: 11_700_000,
      discountReason: 'Group rate',
    });
    const order = (await result.json()) as Booking;
    const deposit = { paymentType: 'deposit', amount: 5_000_000 };
    const original = (await (await cash(order.id, deposit)).json()) as Payment;
    const reason = 'Incorrect cash deposit';
    const voidReceipt = (
      id: string,
      message = reason,
      only = 'payment.void_cash',
    ) =>
      fetch(`${base}/payments/${id}/void-cash`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-test-actor': 'supervisor',
          'x-test-only': 'UI:dashboard/payments,payment.read,' + only,
        },
        body: JSON.stringify({ reason: message }),
      });

    await waitForKafka(
      async () =>
        (await read<Booking>(`bookings/${order.id}`)).paidVnd === 5_000_000,
    );
    expect(
      (await voidReceipt(original.paymentId, reason, 'payment.collect_cash'))
        .status,
    ).toBe(403);
    expect((await voidReceipt(original.paymentId, '  ')).status).toBe(400);

    const attempts = await Promise.all([
      voidReceipt(original.paymentId),
      voidReceipt(original.paymentId),
    ]);

    expect(attempts.map(({ status }) => status).sort()).toEqual([200, 409]);
    await waitForKafka(
      async () => (await read<Booking>(`bookings/${order.id}`)).paidVnd === 0,
    );
    await waitForKafka(() =>
      kafka.messages.some(
        ({ key, topic, metadata }) =>
          key === original.paymentId &&
          topic === kafka.topics.cancelledV2 &&
          metadata.version === 2,
      ),
    );
    await replayPayment(original.paymentId);
    expect(
      await read(
        `bookings?departureId=${departureId}&status=confirmed&paymentStatus=unpaid`,
      ),
    ).toMatchObject({
      total: 1,
      items: [{ id: order.id, paidVnd: 0, remainingVnd: 10_000_000 }],
    });
    expect(await read(`bookings/${order.id}`)).toMatchObject({
      status: 'confirmed',
      paymentStatus: 'unpaid',
      paidVnd: 0,
      remainingVnd: 10_000_000,
    });
    expect(await seats(departureId)).toMatchObject({
      confirmedSeats: 4,
      remainingSeats: 6,
    });
    const activity = await read<PaymentActivity>(
      `payments/${original.paymentId}/activity`,
    );
    expect(activity).toMatchObject({
      transactions: [{ amount: 5_000_000, cashVoided: true }],
      history: [
        { action: 'CREATED' },
        { action: 'SUCCEEDED' },
        {
          action: 'CANCELLED',
          reason,
          actorUserId: 'supervisor',
          performedAt: expect.any(String),
        },
      ],
    });

    if (audit) {
      const [{ transactionId }] = activity.transactions;
      const staff = { type: 'staff', userId: 'booking-staff' };
      const manager = { type: 'staff', userId: 'supervisor' };
      const receipts = await events(transactionId, 2);

      expect(receipts).toMatchObject([
        {
          action: 'transaction.voidCash',
          actor: manager,
          occurredAt: activity.history[2].performedAt,
        },
        {
          action: 'transaction.collectCash',
          actor: staff,
          occurredAt: activity.history[1].performedAt,
        },
      ]);
      expect(await events(original.paymentCode, 2)).toMatchObject([
        {
          action: 'payment.voidCash',
          actor: manager,
          occurredAt: activity.history[2].performedAt,
          processId: receipts[0].processId,
        },
        {
          action: 'payment.create',
          actor: staff,
          occurredAt: original.createdAt,
        },
      ]);

      const confirmation = (await events(order.code, 2)).find(
        (event) => event.action === 'booking.confirm',
      );

      expect(confirmation).toMatchObject({
        actor: { type: 'system' },
        processId: receipts[1].processId,
      });
    }

    const balance = await fetch(`${base}/payments/bookings/${order.id}`, {
      headers: {
        'x-test-only': 'UI:dashboard/payments,payment.read,payment.void_cash',
      },
    });

    expect(balance.status).toBe(200);
    expect(await balance.json()).toMatchObject({
      depositPaid: false,
      remainingVnd: 10_000_000,
    });

    const corrected = await cash(order.id, { ...deposit, amount: 3_000_000 });

    expect(corrected.status).toBe(201);
    await waitForKafka(
      async () =>
        (await read<Booking>(`bookings/${order.id}`)).remainingVnd ===
        7_000_000,
    );
    expect(
      await read(`payments/transactions?method=cash&search=${order.code}`),
    ).toMatchObject({
      total: 2,
      transactions: expect.arrayContaining([
        expect.objectContaining({ amount: 5_000_000, cashVoided: true }),
        expect.objectContaining({ amount: 3_000_000, cashVoided: false }),
      ]),
    });

    const transferRequest = (await (
      await create(order.id, { amount: 7_000_000 })
    ).json()) as Payment;

    await transfer(
      bank.base,
      secret,
      17001,
      transferRequest.paymentCode,
      7_000_000,
    );
    expect(await read(`payments/${transferRequest.paymentId}`)).toMatchObject({
      status: 'SUCCEEDED',
    });
    expect((await voidReceipt(transferRequest.paymentId)).status).toBe(409);
    expect(await seats(departureId)).toMatchObject({
      confirmedSeats: 4,
      remainingSeats: 6,
    });
  });

  function cancelOrder(id: string, expectedPaidVnd?: number, headers = {}) {
    return fetch(`${base}/bookings/${id}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ reason: 'customer_requested', expectedPaidVnd }),
    });
  }

  it('cancels open requests, preserves paid deposits and flags delayed bank notifications after releasing seats', async () => {
    const order = await makeOrder();
    const deposit = (await (
      await create(order.id, {
        paymentType: 'deposit',
        amount: 3_000_000,
      })
    ).json()) as Payment;

    await transfer(
      bank.base,
      secret,
      22001,
      deposit.paymentCode,
      deposit.amount,
    );
    await waitForKafka(
      async () =>
        (await read<Booking>(`bookings/${order.id}`)).paidVnd ===
        deposit.amount,
    );

    const firstResponse = await create(order.id, {
      paymentType: 'supplement',
      amount: 10_000_000,
    });
    const extraResponse = await create(order.id, {
      paymentType: 'supplement',
      amount: 8_700_000,
    });

    expect(firstResponse.status).toBe(201);
    expect(extraResponse.status).toBe(201);

    const qr = (await firstResponse.json()) as Payment;
    const extra = (await extraResponse.json()) as Payment;
    const received = new Date().toISOString();

    expect((await cancelOrder(order.id, deposit.amount)).status).toBe(201);
    expect((await cancelOrder(order.id)).status).toBe(409);

    if (audit) {
      const processId = await checkCancellation(qr, 'BOOKING_CANCELLED');
      expect(await checkCancellation(extra, 'BOOKING_CANCELLED')).toBe(
        processId,
      );
      const cancellation = (await events(order.code, 3)).find(
        (event) => event.action === 'booking.cancel',
      );
      expect(cancellation).toMatchObject({
        processId,
        actor: { type: 'staff', userId: 'booking-staff' },
      });
    }

    expect(await read(`payments/${qr.paymentId}`)).toMatchObject({
      status: 'CANCELLED',
    });
    await transfer(
      bank.base,
      secret,
      22002,
      qr.paymentCode,
      qr.amount,
      received,
    );

    expect(await read(`payments/${qr.paymentId}/activity`)).toMatchObject({
      transactions: [
        { status: 'RECONCILIATION_REQUIRED', reason: 'CANCELLED' },
      ],
      history: [
        { action: 'CREATED' },
        { action: 'CANCELLED', reason: 'BOOKING_CANCELLED' },
      ],
    });
    expect(await read(`payments/${deposit.paymentId}/activity`)).toMatchObject({
      transactions: [{ status: 'MATCHED', amount: deposit.amount }],
    });
    expect(await read(`payments/bookings/${order.id}`)).toMatchObject({
      paidVnd: 3_000_000,
      pendingVnd: 0,
    });
    expect(await read(`bookings/${order.id}`)).toMatchObject({
      status: 'cancelled',
      paidVnd: 3_000_000,
    });
    expect(await seats(order.departureId)).toMatchObject({
      heldSeats: 0,
      confirmedSeats: 0,
      remainingSeats: 10,
    });
  });

  function tourRanking(from: string, to: string) {
    return (
      'payments/overview/tours?' +
      new URLSearchParams({ from, to, locale: 'vi' })
    );
  }

  it('ranks five tours by valid receipts across installments and enforces both read permissions', async () => {
    const original = now;
    const path = tourRanking(
      '2028-06-30T17:00:00.000Z',
      '2028-07-31T17:00:00.000Z',
    );
    now = new Date('2028-07-03T08:00:00.000Z');
    issuedAt = now;

    try {
      const tours = [];

      for (let index = 1; index <= 6; index++) {
        const id = randomUUID();
        const title = 'tour-' + index;

        await booking.postgres.query(
          'INSERT INTO tours (id, slug) VALUES ($1, $2)',
          [id, title],
        );

        const order = await makeOrder(id);
        const amount = index * 1_000_000;
        const receipt = await cash(order.id, {
          paymentType: 'deposit',
          amount,
        });

        expect(receipt.status).toBe(201);
        tours.push({ id, title, image: '', amount });

        if (index === 1) {
          expect(
            (
              await cash(order.id, {
                paymentType: 'supplement',
                amount: 6_000_000,
              })
            ).status,
          ).toBe(201);
        }
      }

      expect(await read(path)).toEqual({
        tours: [
          { ...tours[0], amount: 7_000_000 },
          tours[5],
          tours[4],
          tours[3],
          tours[2],
        ],
      });

      for (const deny of [
        'payment.read',
        'UI:dashboard/transactions',
        'tour.get_all',
        'UI:dashboard/tours',
      ]) {
        const denied = await fetch(`${base}/${path}`, {
          headers: { 'x-test-deny': deny },
        });

        expect(denied.status).toBe(403);
      }
    } finally {
      now = original;
      issuedAt = undefined;
    }
  });

  it('reports only valid receipts in their original Vietnam periods after matching and voiding', async () => {
    const original = now;
    const december = '2028-11-30T17:00:00.000Z';
    const january = '2028-12-31T17:00:00.000Z';
    const february = '2029-01-31T17:00:00.000Z';
    const overview = (from: string, to: string, granularity = 'day') =>
      'payments/overview?' + new URLSearchParams({ from, to, granularity });
    const previous = overview(december, january);
    const ranking = tourRanking(december, january);
    const ranked = (amount: number) => ({
      tours: [
        { id: booking.tourId, title: 'mountain-tour', image: '', amount },
      ],
    });
    const current = overview(january, february);
    const cashTime = '2028-12-31T16:58:00.000Z';
    const bankTime = '2028-12-31T16:59:00.000Z';

    now = new Date(cashTime);
    issuedAt = now;

    try {
      const order = await makeOrder();
      const qr = (await (await create(order.id)).json()) as Payment;

      await transfer(bank.base, secret, 24001, 'Travel', qr.amount, bankTime);
      await transfer(bank.base, secret, 24002, 'Travel', 2000, bankTime);

      expect(await read(previous)).toEqual({ collectedAmount: 0, buckets: [] });
      expect(await read(ranking)).toEqual({ tours: [] });

      const deposit = (await (
        await cash((await makeOrder()).id, {
          paymentType: 'deposit',
          amount: 3_000_000,
        })
      ).json()) as Payment;
      const decemberTotals = (amount: number) => ({
        collectedAmount: amount,
        buckets: [{ start: '2028-12-30T17:00:00.000Z', amount }],
      });

      expect(await read(previous)).toEqual(decemberTotals(3_000_000));

      now = new Date(january);
      issuedAt = now;
      const januaryOrder = await makeOrder();

      expect((await cash(januaryOrder.id)).status).toBe(201);

      const januaryTotals = {
        collectedAmount: 21_700_000,
        buckets: [{ start: january, amount: 21_700_000 }],
      };

      expect(await read(current)).toEqual(januaryTotals);

      for (const [id, action] of [
        [24002, 'resolve'],
        [24001, 'confirm'],
      ] as const) {
        const { transactions } = await read<ListTransactionsResponse>(
          'payments/transactions?search=SB' + id,
        );
        const response = await fetch(
          bank.base +
            '/payments/transactions/' +
            transactions[0].transactionId +
            '/' +
            action,
          {
            method: 'POST',
            headers: {
              Authorization:
                'Bearer ' + bank.transactionToken('payment.reconcile'),
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              reason: 'Checked bank statement',
              ...(action === 'confirm' && { paymentId: qr.paymentId }),
            }),
          },
        );

        expect(response.status).toBe(200);
        expect(await read(previous)).toEqual(
          decemberTotals(action === 'confirm' ? 24_700_000 : 3_000_000),
        );
        expect(await read(current)).toEqual(januaryTotals);
        expect(await read(ranking)).toEqual(
          ranked(action === 'confirm' ? 24_700_000 : 3_000_000),
        );
      }

      await waitForKafka(
        async () =>
          (await read<Booking>(`bookings/${order.id}`)).paidVnd === qr.amount,
      );

      expect((await cancelOrder(order.id, qr.amount)).status).toBe(201);
      expect(await read(previous)).toEqual(decemberTotals(24_700_000));

      const result = await fetch(
        `${base}/payments/${deposit.paymentId}/void-cash`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: 'Incorrect receipt' }),
        },
      );

      expect(result.status).toBe(200);
      expect(await read(previous)).toEqual(decemberTotals(21_700_000));
      expect(await read(ranking)).toEqual(ranked(21_700_000));
      expect(await read(current)).toEqual(januaryTotals);
      expect(await read(overview(december, february, 'month'))).toEqual({
        collectedAmount: 43_400_000,
        buckets: [
          { start: december, amount: 21_700_000 },
          ...januaryTotals.buckets,
        ],
      });
      expect(
        await read(overview('2028-12-31T16:00:00.000Z', january, 'hour')),
      ).toEqual({
        collectedAmount: 21_700_000,
        buckets: [{ start: '2028-12-31T16:00:00.000Z', amount: 21_700_000 }],
      });

      for (const deny of ['payment.read', 'UI:dashboard/transactions']) {
        const denied = await fetch(`${base}/${previous}`, {
          headers: { 'x-test-deny': deny },
        });

        expect(denied.status).toBe(403);
      }
    } finally {
      now = original;
      issuedAt = undefined;
    }
  });

  it('closes expired collections exactly at the hold deadline without undoing a manual confirmation', async () => {
    const original = now;
    const holdExpiresAt = new Date(now.getTime() + 300_000).toISOString();
    const departureId = await booking.departure(10, '2030-01-12', 5_900_000);
    const order = async () =>
      (await (
        await booking.create({
          ...booking.body,
          departureId,
          holdExpiresAt,
        })
      ).json()) as Booking;
    const held = await order();
    const confirmed = await order();
    const qr = await expiredQr(held);
    const confirm = await fetch(`${base}/bookings/${confirmed.id}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });

    expect(await confirm.json()).toMatchObject({
      status: 'confirmed',
      paidVnd: 0,
    });
    expect(await read(`payments/${qr.paymentId}`)).toMatchObject({
      status: 'EXPIRED',
      canReissue: true,
    });

    try {
      now = new Date(holdExpiresAt);
      expect(await read(`bookings/${held.id}`)).toMatchObject({
        status: 'cancelled',
        cancellationReason: 'hold_expired',
      });
      expect((await reissue(qr)).status).toBe(409);
      await transfer(
        bank.base,
        secret,
        22003,
        qr.paymentCode,
        qr.amount,
        qr.expiresAt,
      );
      expect(await read(`payments/${qr.paymentId}/activity`)).toMatchObject({
        transactions: [
          { status: 'RECONCILIATION_REQUIRED', reason: 'CANCELLED' },
        ],
      });
      expect(await read(`payments/bookings/${held.id}`)).toMatchObject({
        paidVnd: 0,
        pendingVnd: 0,
      });
      expect(await read(`bookings/${confirmed.id}`)).toMatchObject({
        status: 'confirmed',
        paidVnd: 0,
      });
      expect(await seats(departureId)).toMatchObject({
        heldSeats: 0,
        confirmedSeats: 4,
        remainingSeats: 6,
      });
      const history = await read<BookingHistoryList>(
        `bookings/${held.id}/history`,
      );

      expect(
        history.items.filter(({ action }) => action === 'expired'),
      ).toHaveLength(1);
    } finally {
      now = original;
    }
  });

  it('expires unrelated holds while Payment is unavailable and retries closing the affected QR', async () => {
    const original = now;
    const departureId = await booking.departure(10, '2030-01-12', 5_900_000);
    const holdExpiresAt = new Date(now.getTime() + 120_000).toISOString();
    const input = { ...booking.body, departureId, holdExpiresAt };
    const affected = (await (await booking.create(input)).json()) as Booking;
    const other = (await (await booking.create(input)).json()) as Booking;
    const created = await create(affected.id);

    expect(created.status).toBe(201);

    const qr = (await created.json()) as Payment;

    const processId = randomUUID();

    await payment.rejectAuditWrites(true);
    now = new Date(holdExpiresAt);

    try {
      expect(await seats(departureId, processId)).toMatchObject({
        heldSeats: 0,
        confirmedSeats: 0,
        remainingSeats: 10,
      });
      expect(await read(`bookings/${other.id}`)).toMatchObject({
        status: 'cancelled',
        cancellationReason: 'hold_expired',
      });
    } finally {
      await payment.rejectAuditWrites(false);
      now = original;
    }

    try {
      now = new Date(holdExpiresAt);
      const response = await fetch(`${base}/bookings/${affected.id}`);

      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        status: 'cancelled',
        cancellationReason: 'hold_expired',
      });
      expect(await read(`payments/${qr.paymentId}`)).toMatchObject({
        status: 'CANCELLED',
      });

      if (audit) {
        expect(await checkCancellation(qr, 'BOOKING_CANCELLED')).toBe(
          processId,
        );

        const expiry = (await events(affected.code, 2)).find(
          (event) => event.action === 'booking.expire',
        );

        expect(expiry).toMatchObject({ processId, actor: { type: 'system' } });
      }
    } finally {
      now = original;
    }
  });

  it('never reopens a cancelled or expired hold when the consumer catches up', async () => {
    const cancelled = await makeOrder();
    const expired = (await (
      await booking.create({
        ...booking.body,
        departureId: await booking.departure(10, '2030-01-12', 5_900_000),
        holdExpiresAt: new Date(now.getTime() + 300_000).toISOString(),
      })
    ).json()) as Booking;
    const active = await makeOrder();
    const unmatched = await makeOrder();
    const first = (await (await create(cancelled.id)).json()) as Payment;
    const second = (await (await create(expired.id)).json()) as Payment;
    const third = (await (await create(active.id)).json()) as Payment;
    const late = (await (await create(unmatched.id)).json()) as Payment;

    await kafka.closeApp(consumer);
    await transfer(bank.base, secret, 4001, first.paymentCode);
    await transfer(bank.base, secret, 4002, second.paymentCode);
    await transfer(bank.base, secret, 4003, third.paymentCode);
    await waitForKafka(() =>
      [first, second, third].every((qr) =>
        kafka.messages.some(
          (message) =>
            message.key === qr.paymentId &&
            message.topic === kafka.topics.succeeded,
        ),
      ),
    );

    expect((await cancelOrder(cancelled.id, 0)).status).toBe(409);
    const response = await cancelOrder(cancelled.id, first.amount);

    expect(response.status).toBe(201);
    expect((await cancelOrder(unmatched.id)).status).toBe(201);
    await transfer(bank.base, secret, 4004, late.paymentCode);
    expect(await read(`payments/${late.paymentId}/activity`)).toMatchObject({
      transactions: [
        { status: 'RECONCILIATION_REQUIRED', reason: 'CANCELLED' },
      ],
    });

    const original = now;
    now = new Date(expired.holdExpiresAt);

    try {
      consumer = await startBookingConsumer(booking.postgres, () => now);
      await waitForReceipts();

      expect(await read(`bookings/${active.id}`)).toMatchObject({
        status: 'confirmed',
        paidVnd: third.amount,
      });
      expect(await seats(active.departureId)).toMatchObject({
        heldSeats: 0,
        confirmedSeats: 4,
        remainingSeats: 6,
      });

      for (const [order, paidVnd] of [
        [cancelled, first.amount],
        [expired, second.amount],
        [unmatched, 0],
      ] as const) {
        expect(await read<Booking>(`bookings/${order.id}`)).toMatchObject({
          status: 'cancelled',
          paidVnd,
          paymentStatus: paidVnd ? 'paid' : 'unpaid',
          cancellationReason:
            order === expired ? 'hold_expired' : 'customer_requested',
        });
        expect(await seats(order.departureId)).toMatchObject({
          heldSeats: 0,
          confirmedSeats: 0,
          remainingSeats: 10,
        });
      }
    } finally {
      now = original;
    }
  }, 20_000);

  it('refuses invalid amounts, expired, cancelled and free orders but allows a confirmed trip after departure', async () => {
    const make = async (fields = {}) => {
      const departureId = await booking.departure(10, '2030-01-12', 5_900_000);
      const result = await booking.create({
        ...booking.body,
        departureId,
        ...fields,
      });

      expect(result.status).toBe(201);

      return result.json() as Promise<Booking>;
    };
    const expired = await make();
    const cancelled = await make();
    const free = await make({
      discountVnd: 21_700_000,
      discountReason: 'Complimentary',
    });
    const confirmed = await make();
    const post = (id: string, action: string, body: object) =>
      fetch(`${base}/bookings/${id}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

    expect(
      (await post(cancelled.id, 'cancel', { reason: 'customer_requested' }))
        .status,
    ).toBe(201);
    expect((await post(confirmed.id, 'confirm', {})).status).toBe(201);
    expect((await create(cancelled.id)).status).toBe(409);
    expect((await create(free.id)).status).toBe(409);

    if (audit) {
      const entries = await events(free.code, 2);

      expect(entries).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            action: 'booking.create',
            actor: expect.objectContaining({ type: 'staff' }),
          }),
          expect.objectContaining({
            action: 'booking.confirm',
            actor: { type: 'system' },
          }),
        ]),
      );
    }

    expect((await create(expired.id, { amount: 1.5 })).status).toBe(400);
    expect((await create(expired.id, { amount: 1 })).status).toBe(409);
    expect((await create(expired.id, { expiresInMinutes: 0 })).status).toBe(
      400,
    );
    expect((await create(expired.id, { paymentType: 'cash' })).status).toBe(
      400,
    );

    now = new Date('2030-01-15T00:00:00Z');
    expect((await create(expired.id)).status).toBe(409);

    const result = await create(confirmed.id);

    expect(result.status).toBe(201);
    expect(await result.json()).toMatchObject({
      status: 'PENDING',
      amount: 21_700_000,
    });
  });
});

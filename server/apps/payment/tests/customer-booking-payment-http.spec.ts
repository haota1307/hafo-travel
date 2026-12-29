import { randomUUID } from 'node:crypto';

import { status as GrpcStatus } from '@grpc/grpc-js';
import { ConfigService } from '@nestjs/config';
import { throwError } from 'rxjs';

import { CustomerBookingPaymentsController } from '@bff/booking/controllers/customer-booking-payments.controller';
import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import { CustomerPaymentEventsController } from '@bff/booking/controllers/customer-payment-events.controller';
import { CustomerPaymentEventsService } from '@bff/booking/services/customer-payment-events.service';
import { PaymentCreateController } from '@bff/payment/controllers/payment-create.controller';
import { PaymentReadController } from '@bff/payment/controllers/payment-read.controller';
import { PaymentReconciliationController } from '@bff/payment/controllers/payment-reconciliation.controller';
import { bookingFixture } from '@bff/test/fixtures/booking.fixture';
import { notificationFixture } from '@bff/test/fixtures/notification.fixture';
import { BookingPaymentController } from '@booking/reservation/controllers/booking-payment.controller';
import { BookingPaymentRepository } from '@booking/reservation/repositories/booking-payment.repository';
import { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';
import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import {
  RedisConfiguration,
  RedisProvider,
} from '@common/configuration/redis.config';
import type {
  Booking,
  BookingDepartureList,
  CustomerBookingCreation,
  CustomerBookingDetail,
  CustomerBookingPaymentResponse,
} from '@common/interfaces/grpc/booking/v1/booking';
import type {
  ListTransactionsResponse,
  Payment,
} from '@common/interfaces/grpc/payment/v1/payment';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';

import {
  kafka,
  replayPayment,
  startBookingConsumer,
  transfer,
  waitForReceipts,
} from '@payment/test/booking-payment.fixture';
import { describePayment, PaymentFixture } from '@payment/test/payment-fixture';
import { PaymentHttpFixture } from '@payment/test/payment-http-fixture';

jest.mock(
  '@booking/reservation/payment-topics',
  () =>
    jest.requireActual('@payment/test/booking-payment.fixture').kafka.topics,
);

const describeCustomerPayment = process.env['BOOKING_TEST_DATABASE_URL']
  ? describePayment
  : describe.skip;

describeCustomerPayment('Customer QR payment through BFF HTTP', () => {
  const booking = bookingFixture();
  const inbox = process.env['NOTIFICATION_TEST_KAFKA_BROKERS']
    ? notificationFixture()
    : undefined;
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
  const initialTime = new Date('2030-01-11T03:00:00.000Z');
  let now = initialTime;
  let base: string;
  let deferRequestClosure = false;

  beforeAll(async () => {
    payment.clock = { now: () => now };
    await kafka.observe([
      'succeeded',
      'expired',
      'cancelled',
      'cancelledV2',
      'reconciliationRequired',
      'reconciled',
    ]);
    await payment.start();
    await bank.start(payment);
    await booking.initialize();
    await booking.postgres.query(
      `INSERT INTO tour_locales (tour_id, locale, version, draft_page, published_page, published_at)
       VALUES ($1, 'en', 1, '{"title":"Unpublished title"}', '{"title":"Mountain tour"}', now())`,
      [booking.tourId],
    );
    await startBookingConsumer(booking.postgres, () => now);
    const notifications = await inbox?.initialize();
    await inbox?.serve();
    await inbox?.publishFrom(booking.postgres);

    base = await booking.start({
      now: () => now,
      runExpiryWorker: true,
      permissions: (request) =>
        request.get('x-test-actor') === 'staff'
          ? [
              'UI:dashboard/bookings',
              'booking.create',
              'booking.confirm',
              'booking.change_departure',
              'booking.get_all',
              'UI:dashboard/payments',
              'UI:dashboard/transactions',
              'payment.read',
              'payment.create',
              'payment.collect_cash',
              'payment.reconcile',
            ]
          : [],
      http: {
        controllers: [
          ...(notifications?.controllers ?? []),
          CustomerBookingsController,
          CustomerBookingPaymentsController,
          CustomerPaymentEventsController,
          PaymentCreateController,
          PaymentReadController,
          PaymentReconciliationController,
        ],
        providers: [
          ...(notifications?.providers ?? []),
          { provide: GRPC_SERVICES.PAYMENT_SERVICE, useValue: payment.client },
          CustomerPaymentEventsService,
          {
            provide: RedisProvider,
            useFactory: () =>
              new RedisProvider(
                new ConfigService({ REDIS_CONFIG: new RedisConfiguration() }),
              ),
          },
        ],
      },
      rpc: {
        controllers: [BookingPaymentController],
        providers: [
          {
            provide: GRPC_SERVICES.PAYMENT_SERVICE,
            useValue: {
              getService: () => ({
                ...payment.rpc,
                reviseBookingCollections: (
                  ...args: Parameters<
                    typeof payment.rpc.reviseBookingCollections
                  >
                ) => {
                  if (deferRequestClosure && args[0].closeRequests) {
                    return throwError(() => ({ code: GrpcStatus.UNAVAILABLE }));
                  }

                  return payment.rpc.reviseBookingCollections(...args);
                },
              }),
            },
          },
          BookingPaymentRepository,
          BookingPaymentService,
        ],
      },
    });
  }, 30_000);

  beforeEach(() => {
    now = initialTime;
    deferRequestClosure = false;
  });

  afterAll(async () => {
    await inbox?.close();
    await bank.close();
    await payment.close();
    await kafka.close();
    await booking.close();
  }, 20_000);

  async function createBooking(actor = 'customer-a', price = 10_000_000) {
    const departureId = await booking.departure();
    await booking.postgres.query(
      'UPDATE departures SET price_vnd = $1 WHERE id = $2',
      [price, departureId],
    );
    const response = await fetch(`${base}/account/bookings?locale=en`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': randomUUID(),
        'x-test-actor': actor,
      },
      body: JSON.stringify({
        ...booking.body,
        departureId,
        adultCount: 1,
        childCount: 0,
        infantCount: 0,
        phoneNumber: '0901234567',
        expectedAdultPriceVnd: price,
      }),
    });

    expect(response.status).toBe(201);

    const { booking: created } =
      (await response.json()) as CustomerBookingCreation;

    if (!created) {
      throw new Error('Expected a booking');
    }

    return created;
  }

  if (inbox) {
    it('combines full payment with confirmation and keeps individual receipts separate', async () => {
      const actor = 'receipts-customer';
      const order = await createBooking(actor);
      const pay = async (
        id: string,
        choice: 'full' | 'deposit',
        transaction: number,
      ) => {
        const { payment } = await issued(
          await createQr(id, choice, randomUUID(), actor),
        );
        await transfer(
          bank.base,
          secret,
          transaction,
          payment.transfer.content,
          payment.amountVnd,
          now.toISOString(),
        );

        return payment;
      };
      const paid = await pay(order.id, 'full', 8101);
      const first = await inbox.waitForCount(base, actor, 2);
      expect(first.items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: 'BOOKING_PAID_CONFIRMED',
            target: { kind: 'CUSTOMER_PAYMENT', id: order.id },
            data: { bookingCode: order.code, amountVnd: '10000000' },
          }),
        ]),
      );
      await replayPayment(paid.id);
      const staged = await createBooking(actor);
      await pay(staged.id, 'deposit', 8102);
      await inbox.waitForCount(base, actor, 4);
      await pay(staged.id, 'full', 8103);
      const payments = await inbox.waitForCount(base, actor, 5);
      expect(
        payments.items
          .filter((item) => item.target?.id === staged.id)
          .map((item) => item.type)
          .sort(),
      ).toEqual(['BOOKING_DEPOSIT_CONFIRMED', 'BOOKING_HELD', 'BOOKING_PAID']);
      const free = await createBooking(actor, 0);
      const all = await inbox.waitForCount(base, actor, 6);
      expect(
        all.items.find((item) => item.target?.id === free.id),
      ).toMatchObject({
        type: 'BOOKING_CONFIRMED',
        data: { bookingCode: free.code },
      });
      expect((await inbox.list(base, 'staff')).total).toBe(0);
      expect((await inbox.list(base, 'stranger')).total).toBe(0);
    }, 60000);
  }

  function createQr(
    id: string,
    choice: 'deposit' | 'full',
    key = randomUUID(),
    actor = 'customer-a',
  ) {
    return fetch(`${base}/account/bookings/${id}/payments?locale=en`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': key,
        'x-test-actor': actor,
      },
      body: JSON.stringify({ choice, customerUserId: 'customer-a', amount: 1 }),
    });
  }

  function readQr(
    id: string,
    paymentId: string,
    actor = 'customer-a',
    suffix = '',
  ) {
    return fetch(
      `${base}/account/bookings/${id}/payments/${paymentId}${suffix}?locale=en`,
      { headers: { 'x-test-actor': actor } },
    );
  }

  async function currentPayment(id: string, actor = 'customer-a') {
    return fetch(`${base}/account/bookings/${id}/payments/current?locale=en`, {
      headers: { 'x-test-actor': actor },
    });
  }

  async function readTransactions() {
    const response = await fetch(`${base}/payments/transactions`, {
      headers: { 'x-test-actor': 'staff' },
    });

    expect(response.status).toBe(200);

    const { transactions } =
      (await response.json()) as ListTransactionsResponse;

    return transactions;
  }

  it('shows a transfer warning to the booking owner only when Payment can associate the transfer with the booking', async () => {
    const order = await createBooking();
    const qr = await issued(await createQr(order.id, 'full'));
    const path = `${base}/account/bookings/${order.id}?locale=en`;
    const headers = { 'x-test-actor': 'customer-a' };

    await transfer(
      bank.base,
      secret,
      906,
      'No valid payment code',
      10_000_000,
      now.toISOString(),
    );

    expect(await (await fetch(path, { headers })).json()).not.toHaveProperty(
      'transferNeedsReview',
    );

    await transfer(
      bank.base,
      secret,
      907,
      qr.payment.transfer.content,
      1_000_000,
      now.toISOString(),
    );

    const detail = (await (
      await fetch(path, { headers })
    ).json()) as CustomerBookingDetail;
    const paymentResult = await (await readQr(order.id, qr.payment.id)).json();
    const transactions = await readTransactions();

    expect(detail).toMatchObject({
      code: order.code,
      status: 'pending',
      paidVnd: 0,
      remainingVnd: 10_000_000,
      transferNeedsReview: true,
    });
    expect(paymentResult).toEqual({
      booking: qr.booking,
      payment: qr.payment,
      transferNeedsReview: true,
    });
    expect(transactions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          providerTransactionId: '906',
          status: 'RECONCILIATION_REQUIRED',
          reason: 'MISSING_CODE',
        }),
        expect.objectContaining({
          providerTransactionId: '907',
          status: 'RECONCILIATION_REQUIRED',
          reason: 'UNDERPAID',
          candidatePaymentId: qr.payment.id,
        }),
      ]),
    );
    expect(
      (await fetch(path, { headers: { 'x-test-actor': 'customer-b' } })).status,
    ).toBe(404);
    expect((await readQr(order.id, qr.payment.id, 'customer-b')).status).toBe(
      404,
    );
  });

  it('shows a conflicting transfer for a unique booking code only when no other booking is implicated', async () => {
    const order = await createBooking();
    const other = await createBooking('customer-b');
    const qr = await issued(await createQr(order.id, 'full'));
    const otherQr = await issued(
      await createQr(other.id, 'full', randomUUID(), 'customer-b'),
    );

    for (const [id, content, code] of [
      [910, qr.payment.transfer.content, otherQr.payment.code],
      [911, `${qr.payment.code} ${otherQr.payment.code}`, qr.payment.code],
    ] as const) {
      await transfer(
        bank.base,
        secret,
        id,
        content,
        10_000_000,
        now.toISOString(),
        code,
      );
    }

    expect(await (await currentPayment(order.id)).json()).not.toHaveProperty(
      'transferNeedsReview',
    );
    expect(
      await (await currentPayment(other.id, 'customer-b')).json(),
    ).not.toHaveProperty('transferNeedsReview');

    await transfer(
      bank.base,
      secret,
      912,
      qr.payment.transfer.content,
      10_000_000,
      now.toISOString(),
      'UNRECOGNIZED',
    );

    expect(await (await readQr(order.id, qr.payment.id)).json()).toMatchObject({
      booking: { status: 'pending', remainingVnd: 10_000_000 },
      payment: { status: 'PENDING' },
      transferNeedsReview: true,
    });
    expect(
      await (await currentPayment(other.id, 'customer-b')).json(),
    ).not.toHaveProperty('transferNeedsReview');
    expect(await readTransactions()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          providerTransactionId: '912',
          status: 'RECONCILIATION_REQUIRED',
          reason: 'CONFLICTING_CODE',
          candidatePaymentId: qr.payment.id,
        }),
      ]),
    );
  });

  async function issued(response: Response) {
    const { booking, payment } =
      (await response.json()) as CustomerBookingPaymentResponse;

    if (!booking || !payment?.transfer) {
      throw new Error(
        `Expected transfer details in response ${response.status}`,
      );
    }

    return {
      booking,
      payment: { ...payment, transfer: payment.transfer },
    };
  }

  function updateQr(
    bookingId: string,
    paymentId: string,
    action: string,
    { actor = 'customer-a', confirmed = true, key = randomUUID() } = {},
  ) {
    return fetch(
      `${base}/account/bookings/${bookingId}/payments/${paymentId}/${action}?locale=en`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': key,
          'x-test-actor': actor,
        },
        body: JSON.stringify({ confirmed }),
      },
    );
  }

  it('opens the existing QR and reissues the same collection within the original hold', async () => {
    const order = await createBooking();
    const created = await issued(await createQr(order.id, 'deposit'));
    const path = `${base}/account/bookings/${order.id}/payments`;
    const headers = { 'x-test-actor': 'customer-a' };

    now = new Date('2030-01-11T03:05:00.000Z');
    const current = await fetch(`${path}/current?locale=en`, { headers });

    expect(current.status).toBe(200);
    expect(await current.json()).toMatchObject({
      booking: created.booking,
      payment: created.payment,
    });
    expect(
      (await updateQr(order.id, created.payment.id, 'reissue')).status,
    ).toBe(409);

    now = new Date('2030-01-11T03:20:00.000Z');
    expect(
      (
        await fetch(`${path}/current?locale=en`, {
          headers: { 'x-test-actor': 'customer-b' },
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await updateQr(order.id, created.payment.id, 'reissue', {
          actor: 'customer-b',
        })
      ).status,
    ).toBe(404);

    const reissue = () => updateQr(order.id, created.payment.id, 'reissue');
    const responses = await Promise.all([reissue(), reissue()]);

    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);

    const successful = responses.find(({ status }) => status === 201);

    if (!successful) {
      throw new Error('Expected a replacement QR response');
    }

    const replacement = await issued(successful);

    expect(replacement.booking).toEqual(created.booking);
    expect(replacement.payment).toMatchObject({
      amountVnd: 3_000_000,
      expiresAt: '2030-01-11T03:30:00.000Z',
      status: 'PENDING',
    });
    expect(replacement.payment.id).not.toBe(created.payment.id);

    now = new Date('2030-01-11T03:21:00.000Z');

    for (let occurrence = 0; occurrence < 2; occurrence++) {
      await transfer(
        bank.base,
        secret,
        103,
        created.payment.transfer.content,
        3_000_000,
        '2030-01-11T03:14:00.000Z',
      );
    }

    await waitForKafka(async () => {
      const original = (await (
        await readQr(order.id, created.payment.id)
      ).json()) as CustomerBookingPaymentResponse;
      const replacementStatus = (await (
        await readQr(order.id, replacement.payment.id)
      ).json()) as CustomerBookingPaymentResponse;

      return (
        original.booking?.remainingVnd === 7_000_000 &&
        original.payment?.status === 'SUCCEEDED' &&
        replacementStatus.payment?.status === 'SUCCEEDED'
      );
    });

    expect(
      await (await readQr(order.id, replacement.payment.id)).json(),
    ).toMatchObject({
      booking: { status: 'confirmed', remainingVnd: 7_000_000 },
      payment: {
        id: created.payment.id,
        code: created.payment.code,
        status: 'SUCCEEDED',
      },
    });
    expect(
      (await readQr(order.id, replacement.payment.id, 'customer-b')).status,
    ).toBe(404);

    await transfer(
      bank.base,
      secret,
      908,
      created.payment.transfer.content,
      3_000_000,
      '2030-01-11T03:14:01.000Z',
    );

    expect(await readTransactions()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          providerTransactionId: '103',
          status: 'MATCHED',
        }),
        expect.objectContaining({
          providerTransactionId: '908',
          status: 'RECONCILIATION_REQUIRED',
          reason: 'ALREADY_PAID',
        }),
      ]),
    );
    expect(
      await (await readQr(order.id, created.payment.id)).json(),
    ).toMatchObject({
      booking: { status: 'confirmed', remainingVnd: 7_000_000 },
      transferNeedsReview: true,
    });
  });

  it('keeps the actual transfer for review after the hold was released', async () => {
    const order = await createBooking();
    const initial = await issued(await createQr(order.id, 'full'));
    const customerHeaders = { 'x-test-actor': 'customer-a' };
    const staffHeaders = { 'x-test-actor': 'staff' };

    now = new Date('2030-01-11T03:20:00.000Z');
    const qr = await issued(
      await updateQr(order.id, initial.payment.id, 'reissue'),
    );

    expect(qr.payment.expiresAt).toBe('2030-01-11T03:30:00.000Z');

    now = new Date('2030-01-11T03:30:00.000Z');
    const staffBooking = await fetch(`${base}/bookings/${order.id}?locale=en`, {
      headers: staffHeaders,
    });
    const cancelled = (await staffBooking.json()) as Booking;

    expect(cancelled.status).toBe('cancelled');

    const departureList = await fetch(`${base}/bookings/departures?locale=en`, {
      headers: staffHeaders,
    });
    const { items } = (await departureList.json()) as BookingDepartureList;

    expect(items.find(({ id }) => id === cancelled.departureId)).toMatchObject({
      heldSeats: 0,
      confirmedSeats: 0,
      remainingSeats: 10,
    });

    now = new Date('2030-01-11T03:32:00.000Z');
    await transfer(
      bank.base,
      secret,
      909,
      qr.payment.transfer.content,
      10_000_000,
      '2030-01-11T03:29:00.000Z',
    );
    await waitForKafka(async () => {
      const detail = await fetch(
        `${base}/account/bookings/${order.id}?locale=en`,
        { headers: customerHeaders },
      );
      const result = (await detail.json()) as CustomerBookingDetail;

      return result.transferNeedsReview === true;
    });

    const detail = await fetch(
      `${base}/account/bookings/${order.id}?locale=en`,
      { headers: customerHeaders },
    );

    expect(await detail.json()).toMatchObject({
      code: order.code,
      status: 'cancelled',
      paidVnd: 0,
      remainingVnd: 0,
      payments: [],
      transferNeedsReview: true,
    });
    expect(await (await readQr(order.id, qr.payment.id)).json()).toMatchObject({
      booking: { status: 'cancelled', remainingVnd: 0 },
      payment: { status: 'CANCELLED' },
      transferNeedsReview: true,
    });
    const received = (await readTransactions()).find(
      ({ providerTransactionId }) => providerTransactionId === '909',
    );

    expect(received).toMatchObject({
      status: 'RECONCILIATION_REQUIRED',
      candidatePaymentId: qr.payment.id,
      amount: 10_000_000,
      occurredAt: '2030-01-11T03:29:00.000Z',
    });

    const resolved = await fetch(
      `${base}/payments/transactions/${received?.transactionId}/resolve`,
      {
        method: 'POST',
        headers: { ...staffHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Returned funds outside the booking' }),
      },
    );

    expect(resolved.status).toBe(200);
    expect(
      await (
        await fetch(`${base}/account/bookings/${order.id}?locale=en`, {
          headers: customerHeaders,
        })
      ).json(),
    ).not.toHaveProperty('transferNeedsReview');

    const updatedDepartures = await fetch(
      `${base}/bookings/departures?locale=en`,
      { headers: staffHeaders },
    );
    const updated = (await updatedDepartures.json()) as BookingDepartureList;

    expect(
      updated.items.find(({ id }) => id === cancelled.departureId),
    ).toMatchObject({
      heldSeats: 0,
      confirmedSeats: 0,
      remainingSeats: 10,
    });
  });

  it('keeps a transfer for review while a cancellation request is pending', async () => {
    const order = await createBooking();
    const qr = await issued(await createQr(order.id, 'full'));
    const confirmed = await fetch(`${base}/bookings/${order.id}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-actor': 'staff' },
      body: '{}',
    });

    expect(confirmed.status).toBe(201);

    const path = `${base}/account/bookings/${order.id}`;
    const headers = { 'x-test-actor': 'customer-a' };
    const detail = async () => {
      const response = await fetch(`${path}?locale=en`, { headers });

      return response.json() as Promise<CustomerBookingDetail>;
    };

    deferRequestClosure = true;

    try {
      const requested = await fetch(`${path}/cancellation-request`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'customer_requested' }),
      });

      expect(requested.status).toBe(201);

      now = new Date('2030-01-11T03:01:00.000Z');
      const content = qr.payment.transfer?.content ?? '';

      expect(content).toBeTruthy();

      await transfer(
        bank.base,
        secret,
        91_000,
        content,
        10_000_000,
        now.toISOString(),
      );
      await waitForKafka(() =>
        kafka.messages.some(
          ({ key, topic }) =>
            key === qr.payment.id && topic === kafka.topics.succeeded,
        ),
      );
      await waitForReceipts();

      expect(await detail()).toMatchObject({
        paidVnd: 0,
        customerRequest: { status: 'pending' },
      });
    } finally {
      deferRequestClosure = false;
    }

    await waitForKafka(
      async () => (await detail()).transferNeedsReview === true,
    );
    expect(await detail()).toMatchObject({ paidVnd: 0, status: 'confirmed' });
  });

  it('requires confirmation to switch to full payment and sends transfers using the old QR to reconciliation', async () => {
    const order = await createBooking();
    const deposit = await issued(await createQr(order.id, 'deposit'));
    const key = randomUUID();
    const switchQr = (confirmed = true) =>
      updateQr(order.id, deposit.payment.id, 'switch-to-full', {
        confirmed,
        key,
      });

    expect((await switchQr(false)).status).toBe(400);
    const unsupported = await updateQr(order.id, deposit.payment.id, 'cancel');

    expect(unsupported.status).toBe(400);
    expect(await unsupported.json()).toMatchObject({
      message: 'Validation failed (enum string is expected)',
    });

    const switched = await switchQr();
    const full = await issued(switched);

    expect(switched.status).toBe(201);
    expect(full.payment).toMatchObject({
      status: 'PENDING',
      amountVnd: 10_000_000,
    });
    expect((await issued(await switchQr())).payment.id).toBe(full.payment.id);
    expect(
      await (await readQr(order.id, deposit.payment.id)).json(),
    ).toMatchObject({ payment: { status: 'CANCELLED' } });

    await transfer(
      bank.base,
      secret,
      104,
      deposit.payment.transfer.content,
      3_000_000,
      now.toISOString(),
    );
    await waitForKafka(() =>
      kafka.messages.some(
        ({ topic, payload }) =>
          topic === kafka.topics.reconciliationRequired &&
          'providerTransactionId' in payload &&
          payload.providerTransactionId === '104',
      ),
    );

    expect(
      await (await readQr(order.id, full.payment.id)).json(),
    ).toMatchObject({
      booking: { status: 'pending', remainingVnd: 10_000_000 },
      payment: { status: 'PENDING' },
      transferNeedsReview: true,
    });
    expect(await readTransactions()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          providerTransactionId: '104',
          status: 'RECONCILIATION_REQUIRED',
          candidatePaymentId: deposit.payment.id,
        }),
      ]),
    );
  });

  it('rejects a switch when Payment has already received the deposit', async () => {
    const order = await createBooking();
    const deposit = await issued(await createQr(order.id, 'deposit'));

    await transfer(
      bank.base,
      secret,
      105,
      deposit.payment.transfer.content,
      3_000_000,
      now.toISOString(),
    );

    expect(
      (await updateQr(order.id, deposit.payment.id, 'switch-to-full')).status,
    ).toBe(409);
  });

  it('keeps staff payment terms and lets linked customers pay in full when there is no QR', async () => {
    const headers = { 'x-test-actor': 'staff' };

    async function createLinkedBooking() {
      const response = await booking.create(
        {
          ...booking.body,
          departureId: await booking.departure(),
          adultCount: 1,
          childCount: 0,
          infantCount: 0,
          customerUserId: 'customer-a',
        },
        headers,
      );

      expect(response.status).toBe(201);

      return (await response.json()) as Booking;
    }

    const linked = await createLinkedBooking();
    const staff = await fetch(`${base}/payments`, {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
        'Idempotency-Key': randomUUID(),
      },
      body: JSON.stringify({
        bookingId: linked.id,
        amount: 1_580_000,
        paymentType: 'deposit',
        expiresInMinutes: 20,
      }),
    });
    const arranged = (await staff.json()) as Payment;

    expect(staff.status).toBe(201);

    const current = await fetch(
      `${base}/account/bookings/${linked.id}/payments/current?locale=en`,
      { headers: { 'x-test-actor': 'customer-a' } },
    );

    expect(await current.json()).toMatchObject({
      payment: {
        id: arranged.paymentId,
        amountVnd: 1_580_000,
        expiresAt: '2030-01-11T03:20:00.000Z',
      },
      canSwitchToFull: false,
    });
    expect((await createQr(linked.id, 'full')).status).toBe(409);

    now = new Date('2030-01-11T03:21:00.000Z');
    const expired = await fetch(
      `${base}/account/bookings/${linked.id}/payments/current?locale=en`,
      { headers: { 'x-test-actor': 'customer-a' } },
    );

    expect(await expired.json()).toMatchObject({
      payment: { id: arranged.paymentId, status: 'EXPIRED' },
      canReissue: false,
    });
    expect(
      (await updateQr(linked.id, arranged.paymentId, 'reissue')).status,
    ).toBe(409);

    const unarranged = await createLinkedBooking();

    expect((await createQr(unarranged.id, 'deposit')).status).toBe(409);
    expect(
      (await issued(await createQr(unarranged.id, 'full'))).payment.amountVnd,
    ).toBe(7_900_000);
  });

  it('accepts a 30% deposit, confirms the held booking and leaves a seven million balance', async () => {
    const order = await createBooking();
    const response = await createQr(order.id, 'deposit');

    const qr = await issued(response);

    expect({ status: response.status, ...qr }).toMatchObject({ status: 201 });

    expect(qr).toEqual({
      booking: {
        id: order.id,
        code: order.code,
        status: 'pending',
        tourTitle: 'Mountain tour',
        departureDate: '2030-01-12',
        totalVnd: 10_000_000,
        remainingVnd: 10_000_000,
        holdExpiresAt: '2030-01-11T03:30:00.000Z',
      },
      payment: {
        id: expect.any(String),
        code: expect.any(String),
        status: 'PENDING',
        amountVnd: 3_000_000,
        expiresAt: '2030-01-11T03:15:00.000Z',
        transfer: {
          bankCode: 'Vietcombank',
          accountNumber: '0012345678',
          accountName: 'TAI KHOAN THU',
          content: expect.any(String),
        },
      },
    });

    now = new Date('2030-01-11T03:05:00.000Z');
    await transfer(
      bank.base,
      secret,
      101,
      qr.payment.transfer.content,
      3_000_000,
      now.toISOString(),
    );
    await waitForKafka(async () => {
      const settled = await readQr(order.id, qr.payment.id);
      const result = (await settled.json()) as CustomerBookingPaymentResponse;

      return (
        result.booking?.status === 'confirmed' &&
        result.booking.remainingVnd === 7_000_000 &&
        result.payment?.status === 'SUCCEEDED' &&
        result.payment.amountVnd === 3_000_000
      );
    });

    expect(await (await currentPayment(order.id)).json()).toMatchObject({
      canCreate: true,
    });
    expect(
      (await issued(await createQr(order.id, 'full'))).payment.amountVnd,
    ).toBe(7_000_000);
  });

  it('collects the entire remaining balance after a staff installment and the Vietnam payment deadline', async () => {
    const order = await createBooking();
    const { payment: deposit } = await issued(
      await createQr(order.id, 'deposit'),
    );
    const staffHeaders = { 'x-test-actor': 'staff' };
    const customerHeaders = { 'x-test-actor': 'customer-a' };
    const customerDetail = async () =>
      (
        await fetch(`${base}/account/bookings/${order.id}?locale=en`, {
          headers: customerHeaders,
        })
      ).json();
    const staffDetail = async () =>
      (
        await fetch(`${base}/bookings/${order.id}?locale=en`, {
          headers: staffHeaders,
        })
      ).json() as Promise<Booking>;

    await transfer(
      bank.base,
      secret,
      106,
      deposit.transfer.content,
      3_000_000,
      now.toISOString(),
    );
    await waitForKafka(
      async () => (await staffDetail()).remainingVnd === 7_000_000,
    );

    const cash = await fetch(`${base}/payments/cash`, {
      method: 'POST',
      headers: {
        ...staffHeaders,
        'Content-Type': 'application/json',
        'Idempotency-Key': randomUUID(),
      },
      body: JSON.stringify({
        bookingId: order.id,
        amount: 2_000_000,
        paymentType: 'supplement',
        occurredAt: now.toISOString(),
      }),
    });

    expect(cash.status).toBe(201);
    await waitForKafka(
      async () => (await staffDetail()).remainingVnd === 5_000_000,
    );

    for (const instant of [
      '2030-01-11T16:58:59.999Z',
      '2030-01-11T16:59:00.000Z',
      '2030-01-11T17:00:00.000Z',
    ]) {
      now = new Date(instant);

      expect(await (await currentPayment(order.id)).json()).toMatchObject({
        booking: { status: 'confirmed', remainingVnd: 5_000_000 },
        canCreate: true,
      });
    }

    expect((await currentPayment(order.id, 'customer-b')).status).toBe(404);
    expect((await createQr(order.id, 'deposit')).status).toBe(409);

    const key = randomUUID();
    const { payment: balance } = await issued(
      await createQr(order.id, 'full', key),
    );

    expect(balance.amountVnd).toBe(5_000_000);

    await transfer(
      bank.base,
      secret,
      107,
      balance.transfer.content,
      5_000_000,
      now.toISOString(),
    );

    await waitForKafka(async () => (await staffDetail()).remainingVnd === 0);
    await waitForKafka(() =>
      kafka.messages.some(
        ({ key, topic }) =>
          key === balance.id && topic === kafka.topics.succeeded,
      ),
    );
    await replayPayment(balance.id);

    const settled = {
      status: 'confirmed',
      paymentStatus: 'paid',
      paidVnd: 10_000_000,
      remainingVnd: 0,
    };

    expect(await customerDetail()).toMatchObject({
      ...settled,
      payments: expect.arrayContaining([
        { paymentType: 'deposit', amountVnd: 3_000_000 },
        { paymentType: 'supplement', amountVnd: 2_000_000 },
        { paymentType: 'full', amountVnd: 5_000_000 },
      ]),
    });
    expect(await staffDetail()).toMatchObject(settled);
    const departures = await fetch(`${base}/bookings/departures?locale=en`, {
      headers: staffHeaders,
    });

    expect(departures.status).toBe(200);
    const { items } = (await departures.json()) as BookingDepartureList;
    const { departureId } = await staffDetail();

    expect(items.find(({ id }) => id === departureId)).toMatchObject({
      heldSeats: 0,
      confirmedSeats: 1,
      remainingSeats: 9,
    });
    expect(await (await currentPayment(order.id)).json()).toMatchObject({
      canCreate: false,
    });
    expect((await createQr(order.id, 'full')).status).toBe(409);
    expect(await (await createQr(order.id, 'full', key)).json()).toMatchObject({
      payment: { id: balance.id, status: 'SUCCEEDED' },
    });
  });

  it.each([
    [9_000_000, 'overpaid', 0, 980],
    [11_000_000, 'partial', 1_000_000, 981],
  ])(
    'keeps the original receipt when a fully paid booking changes to a %d VND departure',
    async (totalVnd, paymentStatus, remainingVnd, transactionId) => {
      const order = await createBooking();
      const { payment: qr } = await issued(await createQr(order.id, 'full'));
      const path = `${base}/account/bookings/${order.id}`;
      const customerHeaders = { 'x-test-actor': 'customer-a' };
      const detail = async () =>
        (await (
          await fetch(path, { headers: customerHeaders })
        ).json()) as CustomerBookingDetail;

      await transfer(
        bank.base,
        secret,
        transactionId,
        qr.transfer.content,
        10_000_000,
        now.toISOString(),
      );
      await waitForKafka(async () => (await detail()).paidVnd === 10_000_000);
      const departureDate = '2030-01-13';
      const departureId = await booking.departure(2, departureDate);
      await booking.postgres.query(
        'UPDATE departures SET price_vnd = $1 WHERE id = $2',
        [totalVnd, departureId],
      );

      const submitted = await fetch(`${path}/departure-change-request`, {
        method: 'POST',
        headers: { ...customerHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          departureId,
          expectedDepartureDate: departureDate,
          expectedTotalVnd: totalVnd,
          expectedPriceDifferenceVnd: totalVnd - 10_000_000,
        }),
      });
      expect(submitted.status).toBe(201);
      const { customerRequest } =
        (await submitted.json()) as CustomerBookingDetail;

      if (!customerRequest) {
        throw new Error('Expected a departure change request');
      }

      const approved = await fetch(
        `${base}/bookings/${order.id}/departure-change-requests/${customerRequest.id}/resolve`,
        {
          method: 'POST',
          headers: {
            'x-test-actor': 'staff',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            decision: 'approved',
            reason: 'Reviewed the agreed fare',
          }),
        },
      );
      expect(approved.status).toBe(201);
      expect(await detail()).toMatchObject({
        code: order.code,
        departureDate,
        totalVnd,
        paidVnd: 10_000_000,
        remainingVnd,
        paymentStatus,
        payments: [{ paymentType: 'full', amountVnd: 10_000_000 }],
      });
      expect(await (await currentPayment(order.id)).json()).toMatchObject({
        canCreate: remainingVnd > 0,
      });

      const nextQr = await createQr(order.id, 'full');

      if (remainingVnd > 0) {
        expect((await issued(nextQr)).payment.amountVnd).toBe(1_000_000);
      } else {
        expect(nextQr.status).toBe(409);
      }
    },
  );

  it('settles the full amount and scopes payment creation, status and image to the booking owner', async () => {
    const order = await createBooking();
    const otherOrder = await createBooking();
    const key = randomUUID();

    expect((await createQr(order.id, 'full', key, 'customer-b')).status).toBe(
      404,
    );

    const response = await createQr(order.id, 'full', key);
    const created = await issued(response);

    expect(response.status).toBe(201);
    expect(created.payment).toMatchObject({
      status: 'PENDING',
      amountVnd: 10_000_000,
    });
    expect(response.headers.get('cache-control')).toBe('no-store');

    const id = created.payment.id;

    expect((await createQr(order.id, 'full', key, 'customer-b')).status).toBe(
      404,
    );
    expect((await readQr(order.id, id, 'customer-b')).status).toBe(404);
    expect((await readQr(order.id, id, 'customer-b', '/qr')).status).toBe(404);
    expect((await readQr(otherOrder.id, id)).status).toBe(404);
    expect((await readQr(otherOrder.id, id, 'customer-a', '/qr')).status).toBe(
      404,
    );

    const replay = await createQr(order.id, 'full', key);

    expect(await replay.json()).toEqual(created);

    now = new Date('2030-01-11T03:05:00.000Z');
    await transfer(
      bank.base,
      secret,
      102,
      created.payment.transfer.content,
      10_000_000,
      now.toISOString(),
    );
    await waitForKafka(async () => {
      const settled = await readQr(order.id, id);
      const result = (await settled.json()) as CustomerBookingPaymentResponse;

      return (
        result.booking?.status === 'confirmed' &&
        result.booking.remainingVnd === 0 &&
        result.payment?.status === 'SUCCEEDED' &&
        result.payment.amountVnd === 10_000_000
      );
    });
    expect((await readQr(order.id, id, 'customer-a', '/qr')).status).toBe(409);
  });

  it('notifies only the booking owner when a transfer confirms the booking', async () => {
    const order = await createBooking();
    const { payment: pending } = await issued(await createQr(order.id, 'full'));
    const url = `${base}/account/bookings/${order.id}/payments/${pending.id}/events?locale=en`;
    const signal = AbortSignal.timeout(10_000);
    const otherCustomer = await fetch(url, {
      headers: { 'x-test-actor': 'customer-b' },
      signal,
    });

    expect(otherCustomer.status).toBe(404);
    await otherCustomer.body?.cancel();

    const response = await fetch(url, {
      headers: { 'x-test-actor': 'customer-a' },
      signal,
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/event-stream');

    if (!response.body) {
      throw new Error('Expected an SSE response body');
    }

    const reader = response.body
      .pipeThrough(new TextDecoderStream())
      .getReader();

    async function readEvent(event: string) {
      let data = '';

      while (!data.includes(`event: ${event}\n`)) {
        const next = await reader.read();

        if (next.done) {
          throw new Error(`SSE closed before ${event}`);
        }

        data += next.value;
      }
    }

    try {
      await readEvent('ready');
      await transfer(
        bank.base,
        secret,
        909028,
        pending.transfer.content,
        10_000_000,
        now.toISOString(),
      );
      await readEvent('payment-updated');

      const result = await (await readQr(order.id, pending.id)).json();

      expect(result).toMatchObject({
        booking: { status: 'confirmed', remainingVnd: 0 },
        payment: { status: 'SUCCEEDED' },
      });
    } finally {
      await reader.cancel();
    }
  }, 15_000);

  it('caps QR validity at the hold deadline', async () => {
    now = new Date('2030-01-11T16:50:00.000Z');
    const order = await createBooking();
    const response = await createQr(order.id, 'full');
    const created = await issued(response);

    expect(response.status).toBe(201);
    expect(created.booking.holdExpiresAt).toBe('2030-01-11T16:59:00.000Z');
    expect(created.payment.expiresAt).toBe('2030-01-11T16:59:00.000Z');

    now = new Date('2030-01-11T16:59:00.000Z');
    const expired = await readQr(order.id, created.payment.id);

    expect(await expired.json()).toMatchObject({
      payment: { status: 'EXPIRED' },
    });
    expect(
      (await readQr(order.id, created.payment.id, 'customer-a', '/qr')).status,
    ).toBe(409);
  });
});

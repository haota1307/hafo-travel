import { randomUUID } from 'node:crypto';

import { status as GrpcStatus } from '@grpc/grpc-js';
import { ConfigService } from '@nestjs/config';
import { from, mergeMap, of, throwError } from 'rxjs';

import { CustomerBookingPaymentsController } from '@bff/booking/controllers/customer-booking-payments.controller';
import { SagasController } from '@bff/booking/controllers/sagas.controller';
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
  SagaDetail,
  SagaListResponse,
} from '@common/interfaces/grpc/booking/v1/booking';
import type {
  ListTransactionsResponse,
  Payment,
} from '@common/interfaces/grpc/payment/v1/payment';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';
import {
  SagaOrchestrationRepository,
  SagaOrchestrationService,
} from '@common/saga-orchestration';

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
  let beforeCreate: (() => Promise<void>) | undefined;
  let unavailable = false;
  let loseCreateResponse = false;
  let loseRejectionResponse = false;
  let cannotVerifyTransfer = false;
  let rejections = 0;
  let afterCreate: (() => Promise<void>) | undefined;
  let beforeCheckoutCheck: (() => Promise<void>) | undefined;
  const closedBookings: string[] = [];
  let createCalls = 0;
  let consumer: Awaited<ReturnType<typeof startBookingConsumer>>;
  const checkoutChecks: Date[] = [];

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
    consumer = await startBookingConsumer(
      booking.postgres,
      () => now,
      payment.client,
    );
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
              'UI:dashboard/sagas',
              'saga.read',
              'saga.retry',
              'saga.resolve',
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
          SagasController,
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
                getTransaction: (
                  ...args: Parameters<typeof payment.rpc.getTransaction>
                ) =>
                  cannotVerifyTransfer
                    ? throwError(() => ({ code: GrpcStatus.UNAVAILABLE }))
                    : payment.rpc.getTransaction(...args),
                getBookingCollections: (
                  ...args: Parameters<typeof payment.rpc.getBookingCollections>
                ) => {
                  if (args[0].collectionId) {
                    checkoutChecks.push(now);

                    if (beforeCheckoutCheck) {
                      return from(beforeCheckoutCheck()).pipe(
                        mergeMap(() =>
                          payment.rpc.getBookingCollections(...args),
                        ),
                      );
                    }
                  }

                  if (unavailable) {
                    return throwError(() => ({ code: GrpcStatus.UNAVAILABLE }));
                  }

                  return payment.rpc.getBookingCollections(...args);
                },
                createPayment: (
                  ...args: Parameters<typeof payment.rpc.createPayment>
                ) =>
                  from(beforeCreate?.() ?? Promise.resolve()).pipe(
                    mergeMap(() => {
                      createCalls++;

                      return payment.rpc.createPayment(...args);
                    }),
                    mergeMap(async (result) => {
                      await afterCreate?.();

                      return result;
                    }),
                    mergeMap((result) =>
                      loseCreateResponse
                        ? throwError(() => ({ code: GrpcStatus.UNAVAILABLE }))
                        : of(result),
                    ),
                  ),
                reviseBookingCollections: (
                  ...args: Parameters<
                    typeof payment.rpc.reviseBookingCollections
                  >
                ) => {
                  if (args[0].departureChange && unavailable) {
                    return throwError(() => ({ code: GrpcStatus.UNAVAILABLE }));
                  }

                  if (args[0].rejectedTransfer) {
                    rejections++;

                    return payment.rpc.reviseBookingCollections(...args).pipe(
                      mergeMap((result) =>
                        loseRejectionResponse
                          ? throwError(() => ({
                              code: GrpcStatus.UNAVAILABLE,
                            }))
                          : of(result),
                      ),
                    );
                  }

                  if (deferRequestClosure && args[0].closeRequests) {
                    return throwError(() => ({ code: GrpcStatus.UNAVAILABLE }));
                  }

                  if (args[0].cancelled) {
                    if (unavailable) {
                      return throwError(() => ({
                        code: GrpcStatus.UNAVAILABLE,
                      }));
                    }

                    closedBookings.push(args[0].referenceId);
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
    unavailable = false;
    loseCreateResponse = false;
    createCalls = 0;
    checkoutChecks.length = 0;
  });

  afterAll(async () => {
    await inbox?.close();
    await bank.close();
    await payment.close();
    await kafka.close();
    await booking.close();
  }, 20_000);

  async function createBooking(
    actor = 'customer-a',
    price = 10_000_000,
    paymentChoice?: 'deposit' | 'full',
  ) {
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
        paymentChoice,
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

  it('rolls back the checkout and leaves the last seat free when commit fails', async () => {
    const actor = 'rolled-back-customer';
    const departureId = await booking.departure(1);
    const key = randomUUID();
    const submit = () =>
      fetch(`${base}/account/bookings?locale=en`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': key,
          'x-test-actor': actor,
        },
        body: JSON.stringify({
          ...booking.body,
          departureId,
          adultCount: 1,
          childCount: 0,
          infantCount: 0,
          phoneNumber: '0901234567',
          expectedAdultPriceVnd: 7_900_000,
          paymentChoice: 'full',
        }),
      });

    await booking.postgres.query(`
      CREATE FUNCTION abort_checkout() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'test commit failure'; END $$;
      CREATE CONSTRAINT TRIGGER abort_checkout AFTER INSERT ON bookings
        DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION abort_checkout();
    `);

    try {
      expect((await submit()).status).toBeGreaterThanOrEqual(500);
    } finally {
      await booking.postgres.query(
        'DROP TRIGGER abort_checkout ON bookings; DROP FUNCTION abort_checkout()',
      );
    }

    const orders = await fetch(`${base}/account/bookings?locale=en`, {
      headers: { 'x-test-actor': actor },
    });

    expect(await orders.json()).toEqual({ items: [] });
    const retried = await submit();
    expect(retried.status).toBe(201);
    const { booking: order } =
      (await retried.json()) as CustomerBookingCreation;

    if (!order) {
      throw new Error('Expected a booking after rollback');
    }

    await waitForKafka(async () => {
      const qr = (await (
        await currentPayment(order.id, actor)
      ).json()) as CustomerBookingPaymentResponse;

      return qr.payment?.amountVnd === 7_900_000;
    });
    const payments = await fetch(`${base}/payments?search=${order.code}`, {
      headers: { 'x-test-actor': 'staff' },
    });

    expect(await payments.json()).toMatchObject({ total: 1 });
  }, 30000);

  async function findSaga(paymentCode: string, name: string) {
    const params = new URLSearchParams({ search: paymentCode, names: name });
    await waitForKafka(async () => {
      const response = await fetch(`${base}/sagas?${params}`, {
        headers: { 'x-test-actor': 'staff' },
      });

      expect(response.status).toBe(200);

      const { items } = (await response.json()) as SagaListResponse;

      for (const item of items) {
        expect(item).toMatchObject({
          name,
          references: expect.arrayContaining([paymentCode]),
        });
      }

      return items.length > 0;
    });
  }

  async function checkoutQr(id: string) {
    await waitForKafka(async () => {
      const result = (await (
        await currentPayment(id)
      ).json()) as CustomerBookingPaymentResponse;

      return Boolean(result.payment);
    });

    return issued(await currentPayment(id));
  }

  it.each([
    ['deposit', 3_000_000, 7_000_000, 92001],
    ['full', 10_000_000, 0, 92002],
  ] as const)(
    'settles %s once when webhook and sync arrive before checkout starts waiting',
    async (choice, amount, remainingVnd, transferId) => {
      await booking.stopSagaWorker();
      const order = await createBooking('customer-a', 10_000_000, choice);
      const checkout = await booking.activeCheckout(order.id);
      let release!: () => void;
      const blocked = new Promise<void>((resolve) => {
        release = resolve;
      });
      let committed = false;
      afterCreate = () => {
        committed = true;

        return blocked;
      };
      const worker = booking.runAnotherSagaWorker();
      const original = globalThis.fetch;

      try {
        await waitForKafka(() => committed);
        const { payment: qr } = await issued(await currentPayment(order.id));
        const date = now.toISOString();
        const provider = jest
          .spyOn(globalThis, 'fetch')
          .mockImplementation(async (url, options) => {
            if (!String(url).startsWith('https://userapi-sandbox.sepay.vn/')) {
              return original(url, options);
            }

            return Response.json({
              status: 'success',
              data: [
                {
                  id: randomUUID(),
                  transaction_content: qr.transfer.content,
                  reference_number: `SB${transferId}`,
                  bank_brand_name: 'Vietcombank',
                  account_number: '0012345678',
                  transaction_date: date,
                  transfer_type: 'in',
                  amount_in: amount,
                  code: null,
                },
              ],
              meta: {
                pagination: { current_page: 1, last_page: 1, has_more: false },
              },
            });
          });

        try {
          const [synced] = await Promise.all([
            fetch(bank.base + '/payments/transactions/sync', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization:
                  'Bearer ' + bank.transactionToken('payment.sync'),
              },
              body: JSON.stringify({ from: date, to: date }),
            }),
            transfer(
              bank.base,
              secret,
              transferId,
              qr.transfer.content,
              amount,
              date,
            ),
          ]);

          expect(await synced.json()).toMatchObject({ data: { processed: 1 } });
        } finally {
          provider.mockRestore();
        }

        await waitForKafka(() =>
          kafka.messages.some(
            ({ key, topic }) =>
              key === qr.id && topic === kafka.topics.succeeded,
          ),
        );
        await waitForReceipts();
        await kafka.closeApp(consumer);
        consumer = await startBookingConsumer(
          booking.postgres,
          () => now,
          payment.client,
        );
        await replayPayment(qr.id);
        await findSaga(qr.code, 'BookingPaymentSettlementSaga');
        expect(await checkout()).toMatchObject({
          status: 'succeeded',
          result: { status: 'confirmed' },
          signalTraces: [{ step: 'awaitConfirmation', reason: 'late' }],
        });
        release();
        await worker;

        const response = await fetch(
          `${base}/account/bookings/${order.id}?locale=en`,
          {
            headers: { 'x-test-actor': 'customer-a' },
          },
        );
        const detail = (await response.json()) as CustomerBookingDetail;

        expect(detail).toMatchObject({
          status: 'confirmed',
          paidVnd: amount,
          remainingVnd,
          payments: [{ paymentType: choice, amountVnd: amount }],
        });
        expect(
          detail.history?.filter(({ action }) => action === 'confirmed'),
        ).toHaveLength(1);
        expect(
          (await readTransactions()).filter(
            ({ paymentId }) => paymentId === qr.id,
          ),
        ).toHaveLength(1);
      } finally {
        afterCreate = undefined;
        release();
        await worker;
        base = await booking.restart();
      }
    },
    20000,
  );

  it.each([
    ['deposit', 3_000_000],
    ['full', 10_000_000],
  ] as const)(
    'prepares %s after the customer closes checkout without sending a payment request',
    async (choice, amountVnd) => {
      const order = await createBooking('customer-a', 10_000_000, choice);

      expect(order.holdExpiresAt).toBe('2030-01-11T03:30:00.000Z');
      const reopened = await checkoutQr(order.id);

      await findSaga(reopened.payment.code, 'BookingCheckoutSaga');
      expect(reopened).toMatchObject({
        booking: {
          id: order.id,
          code: order.code,
          holdExpiresAt: order.holdExpiresAt,
        },
        payment: {
          amountVnd,
          expiresAt: '2030-01-11T03:15:00.000Z',
          status: 'PENDING',
        },
      });
    },
    30000,
  );

  function editContact(id: string) {
    return fetch(`${base}/account/bookings/${id}/contact?locale=en`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-test-actor': 'customer-a',
      },
      body: JSON.stringify({
        name: 'Edited',
        email: 'edited@example.com',
        phoneNumber: '0901234567',
      }),
      signal: AbortSignal.timeout(3000),
    });
  }

  function pausePaymentCreation() {
    let release!: () => void;
    const blocked = new Promise<void>((resolve) => {
      release = resolve;
    });
    const waiting = new Promise<void>((resolve) => {
      beforeCreate = () => {
        resolve();

        return blocked;
      };
    });

    return { waiting, release };
  }

  it('recovers a committed checkout on restart and permits edits while Payment is responding', async () => {
    const { waiting, release } = pausePaymentCreation();

    await booking.stopSagaWorker();
    const order = await createBooking('customer-a', 10_000_000, 'deposit');
    const pending = await (await currentPayment(order.id)).json();

    try {
      base = await booking.restart();
      await waiting;
      const response = await editContact(order.id);

      expect(response.status).toBe(200);
      const detail = await fetch(
        `${base}/account/bookings/${order.id}?locale=en`,
        {
          headers: { 'x-test-actor': 'customer-a' },
        },
      );

      expect(await detail.json()).toMatchObject({
        name: 'Edited',
        holdExpiresAt: order.holdExpiresAt,
      });
    } finally {
      beforeCreate = undefined;
      release();
    }

    await waitForKafka(async () => {
      const current = (await (
        await currentPayment(order.id)
      ).json()) as CustomerBookingPaymentResponse;

      return current.payment?.amountVnd === 3_000_000;
    });
    expect(pending).toMatchObject({ paymentCreating: true, canCreate: false });
  }, 30000);

  it('resumes a held deposit after ten minutes offline when the customer retries during backoff', async () => {
    unavailable = true;
    const order = await createBooking('customer-a', 10_000_000, 'deposit');
    await waitForKafka(() => checkoutChecks.length === 1);
    const pending = await currentPayment(order.id);

    expect(pending.status).toBe(200);
    expect(await pending.json()).toMatchObject({
      booking: { code: order.code, holdExpiresAt: order.holdExpiresAt },
      paymentCreating: true,
      canCreate: false,
    });
    now = new Date(initialTime.getTime() + 600_000);
    await waitForKafka(() => checkoutChecks.length === 2);
    unavailable = false;
    expect(
      (await createQr(order.id, 'retry', randomUUID(), 'other')).status,
    ).toBe(404);
    expect((await createQr(order.id, 'full')).status).toBe(409);
    const retried = await Promise.all([
      createQr(order.id, 'retry'),
      createQr(order.id, 'retry'),
    ]);

    expect(retried.map(({ status }) => status)).toEqual([201, 201]);
    await waitForKafka(async () => {
      const result = (await (
        await currentPayment(order.id)
      ).json()) as CustomerBookingPaymentResponse;

      return Boolean(result.payment);
    });
    const qr = await issued(await currentPayment(order.id));

    expect(qr).toMatchObject({
      booking: { holdExpiresAt: order.holdExpiresAt },
      payment: { amountVnd: 3_000_000, expiresAt: '2030-01-11T03:25:00.000Z' },
    });
    const replay = await issued(await createQr(order.id, 'retry'));

    expect(replay.payment.id).toBe(qr.payment.id);
    const payments = await fetch(`${base}/payments?search=${order.code}`, {
      headers: { 'x-test-actor': 'staff' },
    });

    expect(await payments.json()).toMatchObject({ total: 1 });
  }, 30000);

  it('verifies the original collection immediately after Payment commits but loses the response', async () => {
    loseCreateResponse = true;
    const order = await createBooking('customer-a', 10_000_000, 'deposit');
    await waitForKafka(() => checkoutChecks.length === 2, 4000);
    const qr = await issued(await currentPayment(order.id));

    expect(qr.payment.amountVnd).toBe(3_000_000);
    expect(createCalls).toBe(1);
    expect(checkoutChecks).toEqual([initialTime, initialTime]);
  }, 10000);

  it('checks the original checkout at Payment before allowing staff to confirm it', async () => {
    loseCreateResponse = true;
    afterCreate = async () => {
      unavailable = true;
    };

    try {
      const order = await createBooking('customer-a', 10_000_000, 'deposit');
      const headers = {
        'x-test-actor': 'staff',
        'Content-Type': 'application/json',
      };
      const list = async () => {
        const response = await fetch(
          `${base}/sagas?search=${order.code}&statuses=intervention`,
          { headers },
        );

        return response.json() as Promise<SagaListResponse>;
      };

      await waitForKafka(async () => (await list()).total === 1);
      const { id } = (await list()).items[0];
      const url = `${base}/sagas/${id}`;
      const intervene = async (action: string) => {
        const response = await fetch(url, { headers });
        const { revision } = (await response.json()) as SagaDetail;

        return fetch(url + '/interventions', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            revision,
            action,
            direction: 'execute',
            step: 'createPayment',
            reason: 'Check original QR',
          }),
        });
      };

      const progress = await (await currentPayment(order.id)).json();

      expect(progress).toMatchObject({
        paymentNotice: 'contactSupport',
        canCreate: false,
      });
      expect(JSON.stringify(progress)).not.toMatch(
        /saga|reconciling|step|compensation|proof|paymentCreating|qrImageUrl/i,
      );
      expect((await intervene('confirm')).status).toBe(409);
      unavailable = false;
      expect(await (await intervene('verify')).json()).toMatchObject({
        outcome: 'succeeded',
      });
      expect((await intervene('confirm')).status).toBe(201);
      const qr = await issued(await currentPayment(order.id));

      expect(qr.booking.holdExpiresAt).toBe(order.holdExpiresAt);
      expect(await (await fetch(url, { headers })).json()).toMatchObject({
        references: expect.arrayContaining([qr.payment.code]),
        steps: [{ status: 'succeeded', attempts: 1 }, {}, {}],
      });
      expect(createCalls).toBe(1);
    } finally {
      unavailable = false;
      afterCreate = undefined;
    }
  }, 20000);

  it('stops when a timed-out command cannot be verified, even on retry and restart', async () => {
    const env = jest.replaceProperty(process, 'env', {
      ...process.env,
      BOOKING_SAGA_GRPC_TIMEOUT_MS: '500',
    });
    let release!: () => void;
    const blocked = new Promise<void>((resolve) => {
      release = resolve;
    });
    beforeCreate = () => blocked;

    try {
      base = await booking.restart();
      const order = await createBooking('customer-a', 10_000_000, 'deposit');
      await waitForKafka(() => checkoutChecks.length === 2, 5000);
      const pending = await currentPayment(order.id);

      expect(await pending.json()).toMatchObject({
        booking: { holdExpiresAt: order.holdExpiresAt, status: 'pending' },
        canCreate: false,
      });
      beforeCreate = undefined;
      now = new Date(initialTime.getTime() + 60_000);
      base = await booking.restart();
      expect((await createQr(order.id, 'retry')).status).toBe(409);
      expect((await createQr(order.id, 'deposit')).status).toBe(409);
      expect(createCalls).toBe(0);
    } finally {
      env.restore();
      release();
      beforeCreate = undefined;
      base = await booking.restart();
    }
  }, 20000);

  it('lets a second worker verify a held response only after the configured lease expires', async () => {
    const env = jest.replaceProperty(process, 'env', {
      ...process.env,
      BOOKING_SAGA_LEASE_MS: '5000',
    });
    let release!: () => void;
    const blocked = new Promise<void>((resolve) => {
      release = resolve;
    });
    let committed = false;
    afterCreate = () => {
      committed = true;

      return blocked;
    };

    try {
      base = await booking.restart();
      const order = await createBooking('customer-a', 10_000_000, 'full');
      await waitForKafka(() => committed);
      now = new Date(initialTime.getTime() + 4999);
      await booking.runAnotherSagaWorker();
      expect(checkoutChecks).toHaveLength(1);
      now = new Date(initialTime.getTime() + 5000);
      await booking.runAnotherSagaWorker();
      expect(checkoutChecks).toHaveLength(2);
      const verified = await issued(await currentPayment(order.id));
      release();
      await booking.runAnotherSagaWorker();
      const resumed = await issued(await createQr(order.id, 'retry'));

      expect(resumed.payment.id).toBe(verified.payment.id);
      expect(resumed.booking.holdExpiresAt).toBe(order.holdExpiresAt);
      expect(createCalls).toBe(1);
    } finally {
      env.restore();
      afterCreate = undefined;
      release();
      base = await booking.restart();
    }
  }, 20000);

  it('blocks an in-flight payment creation after the customer cancels a hold', async () => {
    await booking.stopSagaWorker();
    const { waiting, release } = pausePaymentCreation();
    const order = await createBooking('customer-a', 10_000_000, 'full');
    const checkout = await booking.activeCheckout(order.id);
    const worker = booking.runAnotherSagaWorker();

    try {
      await waiting;

      const response = await fetch(
        `${base}/account/bookings/${order.id}/cancel?locale=en`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-test-actor': 'customer-a',
          },
          body: JSON.stringify({ reason: 'customer_requested' }),
        },
      );

      expect(response.status).toBe(204);
      await booking.runAnotherSagaWorker();

      expect(closedBookings.filter((id) => id === order.id)).toHaveLength(1);
      release();
      await worker;

      const payments = await fetch(`${base}/payments?search=${order.code}`, {
        headers: { 'x-test-actor': 'staff' },
      });

      expect(await payments.json()).toMatchObject({ total: 0 });
      expect(await checkout()).toMatchObject({
        status: 'succeeded',
        result: { status: 'cancelled' },
      });
      now = new Date(order.holdExpiresAt);
      await booking.expire();
      await booking.runAnotherSagaWorker();
      expect(closedBookings.filter((id) => id === order.id)).toHaveLength(1);
    } finally {
      beforeCreate = undefined;
      release();
      await worker;
      base = await booking.restart();
    }
  }, 20000);

  it('releases a hold once during concurrent reads and closes its QR when Payment recovers', async () => {
    await booking.stopSagaWorker();
    const order = await createBooking();
    const checkout = await booking.activeCheckout(order.id);
    const qr = await issued(await createQr(order.id, 'deposit'));
    const detail = async () => {
      const response = await fetch(
        `${base}/account/bookings/${order.id}?locale=en`,
        {
          headers: { 'x-test-actor': 'customer-a' },
        },
      );

      return (await response.json()) as CustomerBookingDetail;
    };

    try {
      now = new Date(qr.payment.expiresAt);
      await booking.runAnotherSagaWorker();

      expect((await detail()).status).toBe('pending');

      now = new Date(order.holdExpiresAt);
      unavailable = true;
      const [expired] = await Promise.all([
        detail(),
        booking.expire(),
        booking.runAnotherSagaWorker(),
      ]);

      expect(expired.status).toBe('cancelled');
      expect(
        expired.history?.filter(({ action }) => action === 'expired'),
      ).toHaveLength(1);
      expect((await createQr(order.id, 'full')).status).toBe(409);
      await booking.runAnotherSagaWorker();

      expect(await checkout()).toMatchObject({
        status: 'running',
        steps: [
          { status: 'skipped' },
          { status: 'succeeded', result: { status: 'expired' } },
          { status: 'pending', attempts: 1 },
        ],
      });

      unavailable = false;
      now = new Date(now.getTime() + 1000);
      base = await booking.restart();
      await booking.runAnotherSagaWorker();
      expect(await checkout()).toMatchObject({ status: 'succeeded' });
      await Promise.all([
        detail(),
        booking.expire(),
        booking.runAnotherSagaWorker(),
      ]);
      expect(closedBookings.filter((id) => id === order.id)).toHaveLength(1);
    } finally {
      unavailable = false;
      base = await booking.restart();
    }
  }, 20000);

  it('uses configured retry limits when closing an expired checkout', async () => {
    const env = jest.replaceProperty(process, 'env', {
      ...process.env,
      BOOKING_SAGA_MAX_RETRY_DELAY_MS: '500',
      BOOKING_SAGA_SYNC_ATTEMPTS: '2',
    });

    try {
      base = await booking.restart();
      await booking.stopSagaWorker();
      const order = await createBooking();
      const checkout = await booking.activeCheckout(order.id);
      await issued(await createQr(order.id, 'deposit'));

      unavailable = true;
      now = new Date(order.holdExpiresAt);
      await booking.expire();
      await booking.runAnotherSagaWorker();
      expect(await checkout()).toMatchObject({ dueAt: now.getTime() + 500 });

      now = new Date(now.getTime() + 500);
      await booking.runAnotherSagaWorker();
      expect(await checkout()).toMatchObject({
        status: 'reconciling',
        dueAt: null,
        steps: [{}, {}, { name: 'closePayments', attempts: 2 }],
      });
    } finally {
      unavailable = false;
      env.restore();
      base = await booking.restart();
    }
  }, 20000);

  it('honors the full staff hold and expires it without any open QR', async () => {
    const headers = { 'x-test-actor': 'staff' };
    const response = await booking.create(
      {
        ...booking.body,
        departureId: await booking.departure(10, '2030-01-15'),
        customerUserId: 'customer-a',
      },
      headers,
    );
    const order = (await response.json()) as Booking;
    const checkout = await booking.activeCheckout(order.id);
    const detail = async () => {
      const result = await fetch(`${base}/bookings/${order.id}?locale=en`, {
        headers,
      });

      return result.json();
    };

    expect(order.holdExpiresAt).toBe('2030-01-12T03:00:00.000Z');
    now = new Date('2030-01-12T02:59:59.000Z');
    expect(await detail()).toMatchObject({ status: 'pending' });

    now = new Date(order.holdExpiresAt);
    expect(await detail()).toMatchObject({
      status: 'cancelled',
      cancellationReason: 'hold_expired',
    });
    expect(await checkout()).toMatchObject({
      status: 'succeeded',
      result: { status: 'expired' },
    });
    expect((await createQr(order.id, 'full')).status).toBe(409);
  });

  it('never sends an initial payment request when the hold expires offline', async () => {
    unavailable = true;
    await booking.stopSagaWorker();
    const order = await createBooking('customer-a', 10_000_000, 'deposit');

    for (const seconds of [0, 1, 2, 3, 6, 7, 15, 31, 63, 122, 123, 182, 183]) {
      now = new Date(initialTime.getTime() + seconds * 1000);
      await booking.runAnotherSagaWorker();
    }

    expect(
      checkoutChecks.map(
        (time) => (time.getTime() - initialTime.getTime()) / 1000,
      ),
    ).toEqual([0, 1, 3, 7, 15, 31, 63, 123, 183]);

    now = new Date(order.holdExpiresAt);
    unavailable = false;
    base = await booking.restart();
    await booking.runAnotherSagaWorker();

    expect((await createQr(order.id, 'retry')).status).toBe(409);
    expect(await (await currentPayment(order.id)).json()).toMatchObject({
      canCreate: false,
    });
    expect(createCalls).toBe(0);
  }, 20000);

  it('does not request a QR if staff confirm the hold during the Payment lookup', async () => {
    await booking.stopSagaWorker();
    const order = await createBooking('customer-a', 10_000_000, 'deposit');
    const checkout = await booking.activeCheckout(order.id);
    let confirmed: number | undefined;
    beforeCheckoutCheck = async () => {
      const response = await fetch(`${base}/bookings/${order.id}/confirm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-test-actor': 'staff',
        },
        body: '{}',
      });
      confirmed = response.status;
    };

    try {
      await booking.runAnotherSagaWorker();

      expect(confirmed).toBe(201);
      expect(await checkout()).toMatchObject({
        status: 'succeeded',
        result: { status: 'confirmed' },
        dueAt: null,
      });
      now = new Date(order.holdExpiresAt);

      expect(await (await currentPayment(order.id)).json()).toMatchObject({
        booking: { status: 'confirmed', remainingVnd: 10_000_000 },
      });
      expect(createCalls).toBe(0);
      expect((await createQr(order.id, 'retry')).status).toBe(409);
    } finally {
      beforeCheckoutCheck = undefined;
      base = await booking.restart();
    }
  }, 15000);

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
    choice: 'deposit' | 'full' | 'retry',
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

  it.each(['reissue', 'switch-to-full'])(
    'allows contact edits and returns one QR for concurrent %s retries on a held checkout',
    async (action) => {
      const order = await createBooking('customer-a', 10_000_000, 'deposit');
      const { payment: deposit } = await checkoutQr(order.id);
      const key = randomUUID();
      const change = () => updateQr(order.id, deposit.id, action, { key });

      now = new Date('2030-01-11T03:16:00.000Z');
      const { waiting, release } = pausePaymentCreation();
      const first = change();

      await waiting;
      beforeCreate = undefined;
      let replacement;

      try {
        expect((await editContact(order.id)).status).toBe(200);
        replacement = await issued(await change());
      } finally {
        release();
      }

      expect(replacement.payment.id).not.toBe(deposit.id);
      expect(replacement.payment).toMatchObject({
        amountVnd: action === 'reissue' ? 3_000_000 : 10_000_000,
        expiresAt: order.holdExpiresAt,
      });
      expect(await issued(await first)).toEqual(replacement);
      expect(await issued(await currentPayment(order.id))).toEqual(replacement);
    },
    15000,
  );

  it('opens the existing QR and reissues the same collection within the original hold', async () => {
    const order = await createBooking('customer-a', 10_000_000, 'deposit');
    const created = await checkoutQr(order.id);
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

  async function pendingSettlement(paymentId: string) {
    const repository = consumer.get(SagaOrchestrationRepository);
    const service = consumer.get(SagaOrchestrationService);
    const runs = await repository.due(Number.MAX_SAFE_INTEGER, [
      { name: 'BookingPaymentSettlementSaga', version: 1 },
    ]);
    const run = runs.find(
      ({ input }) =>
        (input as { event: { paymentId: string } }).event.paymentId ===
        paymentId,
    );

    if (!run) {
      throw new Error('Missing payment settlement');
    }

    return { service, run };
  }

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

    await booking.stopSagaWorker();
    let cancelled: Booking;

    try {
      now = new Date('2030-01-11T03:30:00.000Z');
      const staffBooking = await fetch(
        `${base}/bookings/${order.id}?locale=en`,
        {
          headers: staffHeaders,
        },
      );
      cancelled = (await staffBooking.json()) as Booking;

      expect(cancelled.status).toBe('cancelled');

      const departureList = await fetch(
        `${base}/bookings/departures?locale=en`,
        {
          headers: staffHeaders,
        },
      );
      const { items } = (await departureList.json()) as BookingDepartureList;

      expect(
        items.find(({ id }) => id === cancelled.departureId),
      ).toMatchObject({
        heldSeats: 0,
        confirmedSeats: 0,
        remainingSeats: 10,
      });

      now = new Date('2030-01-11T03:30:03.000Z');
      await booking.postgres.query(`
        CREATE FUNCTION lose_settlement_result() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RETURN NULL; END $$;
        CREATE TRIGGER lose_settlement_result BEFORE UPDATE ON saga_runs
          FOR EACH ROW WHEN (OLD.state->>'name' = 'BookingPaymentSettlementSaga'
            AND OLD.state->>'status' = 'running')
          EXECUTE FUNCTION lose_settlement_result();
      `);

      try {
        await transfer(
          bank.base,
          secret,
          909,
          qr.payment.transfer.content,
          10_000_000,
          '2030-01-11T03:29:59.000Z',
        );
        await waitForKafka(() =>
          kafka.messages.some(
            ({ key, topic }) =>
              key === qr.payment.id && topic === kafka.topics.succeeded,
          ),
        );
        await waitForReceipts();
      } finally {
        await booking.postgres.query(
          'DROP TRIGGER lose_settlement_result ON saga_runs; DROP FUNCTION lose_settlement_result()',
        );
      }

      const { service, run } = await pendingSettlement(qr.payment.id);

      expect(run.steps[0].status).toBe('running');
      now = new Date(now.getTime() + 30000);
      rejections = 0;
      loseRejectionResponse = true;
      await booking.runAnotherSagaWorker();
      await booking.runAnotherSagaWorker();
      await booking.runAnotherSagaWorker();

      expect(await service.inspect(run.id)).toMatchObject({
        status: 'compensated',
      });
      expect(rejections).toBe(1);
    } finally {
      loseRejectionResponse = false;
      base = await booking.restart();
    }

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
      occurredAt: '2030-01-11T03:29:59.000Z',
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

    const path = () => `${base}/account/bookings/${order.id}`;
    const headers = { 'x-test-actor': 'customer-a' };
    const detail = async () => {
      const response = await fetch(`${path()}?locale=en`, { headers });

      return response.json() as Promise<CustomerBookingDetail>;
    };

    deferRequestClosure = true;
    await booking.stopSagaWorker();

    try {
      const requested = await fetch(`${path()}/cancellation-request`, {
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
      const { service, run } = await pendingSettlement(qr.payment.id);

      await booking.runAnotherSagaWorker();
      cannotVerifyTransfer = true;
      rejections = 0;

      for (const delay of [0, 1000, 2000, 4000, 8000, 16000]) {
        now = new Date(now.getTime() + delay);
        await booking.runAnotherSagaWorker();
      }

      const failed = await service.inspect(run.id);

      expect(failed).toMatchObject({
        status: 'compensation_failed',
        steps: [
          { compensation: { status: 'failed', attempts: 5 } },
          { status: 'failed' },
        ],
      });
      const progress = async () =>
        (
          await fetch(base + '/sagas/status/payments/' + qr.payment.id, {
            headers: { 'x-test-actor': 'staff' },
          })
        ).json();

      expect(await progress()).toEqual({
        items: [{ operation: 'transfer', runId: run.id, status: 'review' }],
      });
      expect(await detail()).toMatchObject({ transferNeedsReview: true });
      expect(rejections).toBe(0);
      cannotVerifyTransfer = false;

      if (!failed) {
        throw new Error('Missing failed settlement');
      }

      const retry = await fetch(`${base}/sagas/${run.id}/interventions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-test-actor': 'staff',
        },
        body: JSON.stringify({
          revision: failed.revision,
          step: failed.steps[0].name,
          direction: 'compensate',
          action: 'retry',
          reason: 'Payment is reachable again',
        }),
      });

      expect(retry.status).toBe(201);
      await booking.runAnotherSagaWorker();
      expect(await service.inspect(run.id)).toMatchObject({
        status: 'compensated',
      });
      expect(await progress()).toEqual({ items: [] });
      expect(rejections).toBe(1);
    } finally {
      cannotVerifyTransfer = false;
      deferRequestClosure = false;
      base = await booking.restart();
    }

    await waitForKafka(
      async () => (await detail()).transferNeedsReview === true,
    );
    expect(await detail()).toMatchObject({ paidVnd: 0, status: 'confirmed' });
  });

  it('requires confirmation to switch to full payment and sends transfers using the old QR to reconciliation', async () => {
    const order = await createBooking('customer-a', 10_000_000, 'deposit');
    const deposit = await checkoutQr(order.id);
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
    const order = await createBooking('customer-a', 10_000_000, 'deposit');
    const deposit = await checkoutQr(order.id);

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
    const checkout = await booking.activeCheckout(order.id);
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

    const decision = await checkout();
    expect(decision).toMatchObject({
      status: 'succeeded',
      result: { status: 'confirmed' },
    });

    now = new Date(order.holdExpiresAt);
    await booking.expire();
    expect(await (await currentPayment(order.id)).json()).toMatchObject({
      booking: { status: 'confirmed', remainingVnd: 7_000_000 },
      canCreate: true,
    });
    expect(
      (await issued(await createQr(order.id, 'full'))).payment.amountVnd,
    ).toBe(7_000_000);
    expect(await checkout()).toEqual(decision);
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

      unavailable = remainingVnd > 0;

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

      if (unavailable) {
        const progress = await (await currentPayment(order.id)).json();

        expect(progress).toMatchObject({
          paymentNotice: 'updatingFare',
          payment: null,
          canCreate: false,
          booking: { remainingVnd },
        });

        unavailable = false;
        now = new Date(now.getTime() + 60000);
        await waitForKafka(async () => {
          const response = await currentPayment(order.id);
          const current =
            (await response.json()) as CustomerBookingPaymentResponse;

          return current.canCreate === true;
        });
      }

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
    const checkout = await booking.activeCheckout(order.id);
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
    expect(await checkout()).toMatchObject({
      status: 'succeeded',
      result: { status: 'confirmed' },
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

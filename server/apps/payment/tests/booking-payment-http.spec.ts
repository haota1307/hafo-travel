import { notificationFixture } from '@bff/test/fixtures/notification.fixture';
import { mergeMap, of as staffList } from 'rxjs';
import { randomBytes, randomUUID } from 'node:crypto';

import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';

import { waitForKafka } from '@common/kafka-test/kafka-fixture';
import { PaymentHttpFixture } from '@payment/test/payment-http-fixture';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import type { AuditEvent } from '@common/interfaces/grpc/audit/v1/audit';
import type {
  Booking,
  CancellationImpact,
  CancellationCases,
  BookingDepartureList,
  BookingHistoryList,
  CustomerBookingDetail,
} from '@common/interfaces/grpc/booking/v1/booking';
import type {
  Payment,
  PaymentActivity,
  PaymentServiceClient,
  ListTransactionsResponse,
  Refund,
} from '@common/interfaces/grpc/payment/v1/payment';
import { KafkaService } from '@common/kafka';

import { AuditController } from '@bff/audit/controllers/audit.controller';
import { SagasController } from '@bff/booking/controllers/sagas.controller';
import { AuditHistoryFixture } from '@bff/test/audit-history-fixture';
import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import { createBookingDelivery } from '@bff/test/fixtures/booking-audit.fixture';
import { bookingEmailFixture } from '@bff/test/fixtures/booking-email.fixture';
import { PaymentCancellationController } from '@bff/payment/controllers/payment-cancellation.controller';
import { PaymentCreateController } from '@bff/payment/controllers/payment-create.controller';
import { PaymentReadController } from '@bff/payment/controllers/payment-read.controller';
import { DepartureReadinessController } from '@bff/booking/controllers/departure-readiness.controller';
import { DepartureReadinessRpcController } from '@booking/departure-operations/controllers/departure-readiness.controller';
import { DepartureOperationsController } from '@bff/booking/controllers/departure-operations.controller';
import { DepartureOperationsRpcController } from '@booking/departure-operations/controllers/departure-operations.controller';
import { DepartureOperatorRepository } from '@booking/departure-operations/repositories/departure-operator.repository';
import { DepartureOperationsRepository } from '@booking/departure-operations/repositories/departure-operations.repository';
import { DepartureOperationsService } from '@booking/departure-operations/services/departure-operations.service';
import { RefundController } from '@bff/payment/controllers/refund.controller';
import { BookingPaymentController } from '@booking/reservation/controllers/booking-payment.controller';
import { BookingPaymentRepository } from '@booking/reservation/repositories/booking-payment.repository';
import { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';
import { bookingFixture } from '@bff/test/fixtures/booking.fixture';
import { describePayment, PaymentFixture } from '@payment/test/payment-fixture';
import {
  kafka,
  startBookingConsumer,
  startAdjustmentConsumer,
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

const refundBrowserEnabled =
  process.env['REFUND_BROWSER_TEST'] && process.env['PLAYWRIGHT_MODULE'];
const testRefundBrowser = refundBrowserEnabled ? it : it.skip;

describeBookingPayment('Collect booking payments over BFF HTTP', () => {
  const booking = bookingFixture();
  const inbox = process.env['NOTIFICATION_TEST_KAFKA_BROKERS']
    ? notificationFixture({
        getService: () => ({
          listStaffPermissions: () =>
            staffList({
              items: ['refund-handler', 'booking-staff'].map((userId) => ({
                userId,
                permissions: [
                  'UI:dashboard/bookings',
                  'booking.get_all',
                  'UI:dashboard/payments',
                  'payment.read',
                  'refund.create',
                ],
              })),
            }),
        }),
      })
    : undefined;
  const mailer = bookingEmailFixture(true);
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
  let adjustments: Awaited<ReturnType<typeof startAdjustmentConsumer>>;
  let base: string;
  let now = new Date();
  let issuedAt: Date | undefined;
  let onRefundSaved: (() => Promise<void>) | undefined;
  let consumer: Awaited<ReturnType<typeof startBookingConsumer>>;

  beforeAll(
    async () => {
      const auditClient = await audit?.startService();
      payment.clock = { now: () => issuedAt ?? new Date() };

      if (audit) {
        payment.producerOptions = {
          mode: 'BOTH',
          groupId: kafka.groupId('payment'),
          startPosition: 'EARLIEST',
        };
      }

      await kafka.observe([
        'expired',
        'succeeded',
        'reconciliationRequired',
        'reconciled',
        'cancelled',
        'cancelledV2',
        'refundChanged',
      ]);
      await payment.start();
      adjustments = await startAdjustmentConsumer(payment);
      await bank.start(payment);
      await booking.initialize();
      const notifications = await inbox?.initialize();
      await inbox?.serve();
      await inbox?.publishFrom(booking.postgres);

      if (audit) {
        delivery = await createBookingDelivery(booking.postgres);
        await delivery.init();
      }

      consumer = await startBookingConsumer(
        booking.postgres,
        () => now,
        payment.client,
      );

      const payments = {
        provide: GRPC_SERVICES.PAYMENT_SERVICE,
        useValue: {
          getService: (): PaymentServiceClient => ({
            ...payment.rpc,
            createRefund: (...args) =>
              payment.rpc.createRefund(...args).pipe(
                mergeMap(async (response) => {
                  if (response.refund && onRefundSaved) {
                    const afterSave = onRefundSaved;
                    onRefundSaved = undefined;

                    await afterSave();
                  }

                  return response;
                }),
              ),
          }),
        },
      };
      mailer.start();
      base = await booking.start({
        now: () => now,
        permissions: (request) =>
          [
            'UI:dashboard/departure-operations',
            'UI:dashboard/sagas',
            'saga.read',
            'departure_operation.get_all',
            'departure_operation.get_detail',
            'departure_operation.update',
            'departure_operation.confirm',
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
            'UI:dashboard/refunds',
            'payment.read',
            'refund.read',
            'UI:dashboard/tours',
            'tour.get_all',
            'audit.get_all',
            ...(request.get('x-test-reader')
              ? []
              : [
                  'payment.create',
                  'payment.sync',
                  'saga.retry',
                  'payment.cancel',
                  'payment.collect_cash',
                  'payment.void_cash',
                  'refund.create',
                  'refund.void',
                ]),
          ].filter((grant) => {
            const only = request.get('x-test-only');

            return (
              (!only || only.split(',').includes(grant)) &&
              grant !== request.get('x-test-deny')
            );
          }),
        rpc: {
          controllers: [
            BookingPaymentController,
            DepartureReadinessRpcController,
            DepartureOperationsRpcController,
          ],
          providers: [
            ...mailer.providers,
            DepartureOperationsRepository,
            DepartureOperatorRepository,
            DepartureOperationsService,
            payments,
            BookingPaymentRepository,
            BookingPaymentService,
          ],
        },
        http: {
          controllers: [
            ...(notifications?.controllers ?? []),
            ...(auditClient ? [AuditController] : []),
            CustomerBookingsController,
            SagasController,
            RefundController,
            DepartureReadinessController,
            DepartureOperationsController,
            PaymentReadController,
            PaymentCreateController,
            PaymentCancellationController,
          ],
          providers: [
            payments,
            ...(notifications?.providers ?? []),
            ...mailer.providers.filter(
              (provider) =>
                'provide' in provider &&
                provider.provide === GRPC_SERVICES.IDENTITY_SERVICE,
            ),
            ...(auditClient
              ? [
                  {
                    provide: GRPC_SERVICES.AUDIT_SERVICE,
                    useValue: auditClient,
                  },
                ]
              : []),
          ],
        },
      });
    },
    refundBrowserEnabled ? 90_000 : 30_000,
  );

  beforeEach(() => {
    now = new Date();
    issuedAt = undefined;
  });

  afterAll(async () => {
    await inbox?.close();
    await bank.close();
    await payment.close();
    await kafka.close();
    await delivery?.close();
    await audit?.close();
    await booking.close();
    mailer.close();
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

  async function makeOrder(tourId = booking.tourId, phoneNumber?: string) {
    const departureId = await booking.departure(
      10,
      '2030-01-12',
      5_900_000,
      0,
      'open',
      tourId,
    );
    const response = await booking.create({
      ...booking.body,
      departureId,
      phoneNumber,
    });

    expect(response.status).toBe(201);

    return response.json() as Promise<Booking>;
  }

  async function waitForAdjustment(id: string) {
    await waitForKafka(
      async () =>
        !(await read<{ updatingFare?: boolean }>('payments/bookings/' + id))
          .updatingFare,
    );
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

  it('blocks only the revised booking until Payment acknowledges the reduced total', async () => {
    await kafka.closeApp(adjustments);
    const order = await makeOrder();
    const other = await makeOrder();
    const adjust = (discountVnd: number) =>
      fetch(base + '/bookings/' + order.id + '/adjust-price', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ discountVnd, discountReason: 'Reduced cost' }),
      });
    expect((await adjust(16700000)).status).toBe(201);
    const qr = (await (
      await create(order.id, { amount: 5000000 })
    ).json()) as Payment;
    expect(qr.status).toBe('PENDING');
    expect((await adjust(17700000)).status).toBe(201);
    const balance = () =>
      read<{ updatingFare?: boolean }>('payments/bookings/' + order.id);
    expect(await balance()).toMatchObject({
      updatingFare: true,
      totalVnd: 4000000,
    });
    expect((await create(order.id, { amount: 4000000 })).status).toBe(409);
    expect((await create(other.id)).status).toBe(201);
    const progress = () =>
      read<{
        items: { operation: string; status: string; adjustmentId?: string }[];
      }>('sagas/status/bookings/' + order.id);
    expect((await progress()).items).toContainEqual({
      operation: 'adjustment',
      status: 'pending',
    });
    await booking.postgres.query(
      'UPDATE payment_adjustment_outbox SET attempts=9,next_attempt_at=now() WHERE booking_id=$1',
      [order.id],
    );
    await waitForKafka(async () => {
      const [entry] = await booking.postgres.query<{ attempts: number }[]>(
        'SELECT attempts FROM payment_adjustment_outbox WHERE booking_id=$1',
        [order.id],
      );

      return entry.attempts === 10;
    });
    expect((await progress()).items).toContainEqual({
      operation: 'adjustment',
      status: 'pending',
    });
    await booking.postgres.query(
      'UPDATE payment_adjustment_outbox SET attempts=10,next_attempt_at=now() WHERE booking_id=$1',
      [order.id],
    );
    await waitForKafka(async () =>
      (await progress()).items.some(
        (item) => item.status === 'requires_intervention',
      ),
    );
    const item = (await progress()).items.find(
      (item) => item.operation === 'adjustment',
    );
    const retry = (headers = {}) =>
      fetch(
        base + '/sagas/adjustments/' + item?.adjustmentId + '/collection/retry',
        { method: 'POST', headers },
      );
    expect((await retry({ 'x-test-deny': 'payment.sync' })).status).toBe(403);
    expect((await retry()).status).toBe(201);
    expect((await retry()).status).toBe(409);
    adjustments = await startAdjustmentConsumer(payment);
    await waitForKafka(async () => !(await balance()).updatingFare);
    expect(
      (await progress()).items.some((item) => item.operation === 'adjustment'),
    ).toBe(false);
    expect((await payment.get(qr.paymentId)).status).toBe('CANCELLED');
    expect((await create(order.id, { amount: 4000000 })).status).toBe(201);
  });
  it.each([true, false])(
    'reconciles one old QR receipt without confirmation or refund, transfer before adjustment %s',
    async (early) => {
      const order = await makeOrder();
      const adjust = (discountVnd: number) =>
        fetch(base + '/bookings/' + order.id + '/adjust-price', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ discountVnd, discountReason: 'Reduced cost' }),
        });
      expect((await adjust(16700000)).status).toBe(201);
      const qr = (await (
        await create(order.id, { amount: 5000000 })
      ).json()) as Payment;

      if (early) {
        await kafka.closeApp(adjustments);
      }

      expect((await adjust(17700000)).status).toBe(201);

      if (!early) {
        await waitForKafka(
          async () => (await payment.get(qr.paymentId)).status === 'CANCELLED',
        );
      }

      const date = new Date().toISOString();
      const send = () =>
        transfer(
          bank.base,
          secret,
          early ? 81231 : 81232,
          qr.paymentCode,
          5000000,
          date,
        );
      await send();
      await send();

      if (early) {
        await waitForKafka(() =>
          kafka.messages.some(
            ({ topic, key }) =>
              topic === kafka.topics.succeeded && key === qr.paymentId,
          ),
        );
        await waitForReceipts();
        adjustments = await startAdjustmentConsumer(payment);
      }

      const activity = () =>
        read<PaymentActivity>('payments/' + qr.paymentId + '/activity');
      await waitForKafka(async () =>
        (await activity()).transactions.some(
          (t) => t.status === 'RECONCILIATION_REQUIRED',
        ),
      );
      expect((await activity()).transactions).toHaveLength(1);
      expect(await read('bookings/' + order.id)).toMatchObject({
        status: 'pending',
        totalVnd: 4000000,
        paidVnd: 0,
        refundedVnd: 0,
      });
    },
  );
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

  it('shows the refund balance with both booking and payment read grants', async () => {
    const order = await makeOrder();
    const path = `${base}/bookings/${order.id}`;
    const grants =
      'UI:dashboard/bookings,booking.get_all,UI:dashboard/payments,payment.read';
    const balance = {
      totalVnd: 21_700_000,
      paidVnd: 0,
      refundedVnd: 0,
      retainedVnd: 0,
      remainingVnd: 21_700_000,
      refundableVnd: 0,
      refundStatus: 'not_refunded',
    };

    const allowed = await fetch(path, { headers: { 'x-test-only': grants } });
    expect(allowed.status).toBe(200);
    expect(await allowed.json()).toMatchObject(balance);

    for (const deny of ['UI:dashboard/payments', 'payment.read']) {
      const restricted = await fetch(path, {
        headers: { 'x-test-deny': deny },
      });
      expect(restricted.status).toBe(200);
      const detail = await restricted.json();

      for (const key of Object.keys(balance).filter(
        (key) => key !== 'totalVnd',
      )) {
        expect(detail).not.toHaveProperty(key);
      }
    }

    for (const deny of ['UI:dashboard/bookings', 'booking.get_all']) {
      const restricted = await fetch(path, {
        headers: { 'x-test-deny': deny },
      });
      expect(restricted.status).toBe(403);
    }
  });

  it('reprices agreed services after departure and completion against retained money', async () => {
    const departureId = await booking.departure(10, '2030-01-12', 5_900_000);
    const response = await booking.create({
      ...booking.body,
      departureId,
      customerUserId: 'customer-a',
      discountVnd: 16_700_000,
      discountReason: 'Group rate',
    });
    expect(response.status).toBe(201);
    const saved = (await response.json()) as Booking;
    const path = 'bookings/' + saved.id;
    const adjustment = {
      discountVnd: 17_200_000,
      discountReason: 'Museum closed',
    };
    const adjust = (body: object, headers = {}) =>
      fetch(base + '/' + path + '/adjust-price', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body),
      });

    const receipt = await collectCashForRefund(saved.id, 5_000_000, 'full');
    await waitForKafka(
      async () => (await read<Booking>(path)).paidVnd === 5_000_000,
    );
    now = new Date('2030-01-14T03:00:00Z');
    await booking.postgres.query(
      "UPDATE departures SET status='closed', operation_status='departed' WHERE id=$1",
      [departureId],
    );
    expect(
      (
        await adjust(adjustment, {
          'x-test-only':
            'UI:dashboard/departure-operations,departure_operation.update',
        })
      ).status,
    ).toBe(403);
    expect((await adjust({ ...adjustment, discountReason: ' ' })).status).toBe(
      400,
    );
    expect(
      (await adjust({ ...adjustment, discountVnd: 21_700_001 })).status,
    ).toBe(400);
    expect(await read(path)).toMatchObject({ totalVnd: 5_000_000 });
    const beforeAdjustment = await read<{ completionRevision: string }>(
      'departure-operations/' + departureId + '/tasks',
    );
    expect((await adjust(adjustment)).status).toBe(201);

    if (inbox) {
      const refundWork = async (userId: string) =>
        (
          await inbox.list(base, userId, {
            type: 'REFUND_REQUIRED',
            limit: '100',
          })
        ).items.filter((item) => item.target?.id === saved.id);
      await waitForKafka(
        async () => (await refundWork('refund-handler')).length === 1,
        15000,
      );

      expect(await refundWork('booking-staff')).toHaveLength(0);
    }

    expect(await read(path)).toMatchObject({
      totalVnd: 4_500_000,
      refundableVnd: 500_000,
    });
    expect((await recordCashRefund(saved.id, 500_001)).status).toBe(409);
    const trip = 'departure-operations/' + departureId;
    const tasks = () =>
      read<{
        items: {
          id: string;
          status: string;
          amountVnd: number;
          revision: number;
        }[];
        completionRevision: string;
        cashReceipts: { transactionId: string; amountVnd: number }[];
      }>(trip + '/tasks');
    const review = await tasks();
    const complete = (completionRevision: string) =>
      fetch(base + '/' + trip + '/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          returned: true,
          passengersAccountedFor: true,
          completionRevision,
          collectionsRecorded: true,
          cashReceipted: true,
          hasShortage: false,
          safetyControlled: true,
          emergenciesReceived: true,
          actualReturnAt: now.toISOString(),
          outcome: 'planned',
          dateReason: 'Later return',
          tasks: [
            {
              kind: 'refund',
              bookingId: saved.id,
              amountVnd: 500000,
              operatorId: '123456781234567812345678',
              dueDate: '2030-01-15',
              content: 'Museum',
            },
            ...review.cashReceipts.map(({ transactionId, amountVnd }) => ({
              kind: 'remittance',
              bookingId: saved.id,
              amountVnd,
              transactionId,
              operatorId: '123456781234567812345678',
              dueDate: '2030-01-15',
              content: 'Deposit',
              party: 'Cashier',
            })),
          ],
        }),
      });
    expect((await complete(beforeAdjustment.completionRevision)).status).toBe(
      409,
    );
    expect((await tasks()).items).toEqual([]);
    expect((await complete(review.completionRevision)).status).toBe(204);
    const taskId = (await tasks()).items[0].id;
    expect((await recordCashRefund(saved.id, 200000)).status).toBe(201);
    await waitForKafka(
      async () => (await tasks()).items[0].amountVnd === 300000,
    );
    const refund = await recordCashRefund(saved.id, 300000);
    expect(refund.status).toBe(201);
    const { refundId } = (await refund.json()) as Refund;
    await waitForKafka(
      async () => (await tasks()).items[0].status === 'completed',
    );
    await replayPayment(receipt.paymentId);
    const voided = await fetch(
      base + '/payments/refunds/' + refundId + '/void',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Incorrect refund' }),
      },
    );
    expect(voided.status).toBe(200);
    await waitForKafka(
      async () => (await tasks()).items[0].status === 'pending',
    );
    expect((await tasks()).items[0]).toMatchObject({
      id: taskId,
      amountVnd: 300000,
      revision: 4,
    });
    expect((await recordCashRefund(saved.id, 300000)).status).toBe(201);
    await waitForKafka(
      async () => (await tasks()).items[0].status === 'completed',
    );
    expect((await tasks()).items[0]).toMatchObject({ id: taskId, revision: 5 });
    expect(
      (
        await adjust({
          ...adjustment,
          surchargeVnd: 300_000,
          surchargeReason: 'Agreed transfer',
        })
      ).status,
    ).toBe(201);
    const balance = {
      totalVnd: 4_800_000,
      remainingVnd: 300_000,
      refundedVnd: 500_000,
    };
    expect(await read(path)).toMatchObject({
      ...balance,
      departureId,
      adultPriceVnd: saved.adultPriceVnd,
      childPriceVnd: saved.childPriceVnd,
      adultCount: saved.adultCount,
      childCount: saved.childCount,
      passengers: saved.passengers,
    });
    const owner = await fetch(base + '/account/' + path + '?locale=vi', {
      headers: { 'x-test-actor': 'customer-a', 'x-test-only': 'none' },
    });
    expect(await owner.json()).toMatchObject(balance);
    const queue = () =>
      read<{
        items: { departureId: string; kind: string; operatorId: string }[];
        progress: Record<string, { open: number; overdue: number }>;
      }>('departure-operations/tasks/all');
    const outstanding = await queue();
    expect(outstanding.progress[departureId]).toEqual({ open: 2, overdue: 0 });
    expect(outstanding.items).toContainEqual(
      expect.objectContaining({
        departureId,
        kind: 'debt',
        operatorId: '',
        dueDate: '',
      }),
    );
    const assignDebt = () =>
      fetch(base + '/' + trip + '/tasks/new', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'debt',
          bookingId: saved.id,
          amountVnd: 300_000,
          operatorId: '123456781234567812345678',
          dueDate: '2030-01-15',
          content: 'Agreed transfer',
        }),
      });
    expect((await assignDebt()).status).toBe(204);
    expect((await assignDebt()).status).toBe(409);
    const assigned = await queue();
    expect(assigned.progress[departureId]).toEqual({ open: 2, overdue: 0 });
    expect(
      assigned.items.filter(
        (item) => item.departureId === departureId && item.kind === 'debt',
      ),
    ).toMatchObject([{ operatorId: '123456781234567812345678' }]);
    await waitForAdjustment(saved.id);
    const supplement = await collectCashForRefund(saved.id, 300_000, 'full');
    await waitForKafka(async () => (await tasks()).cashReceipts.length === 2);
    const extra = (await tasks()).cashReceipts.find(
      (item) => item.amountVnd === 300_000,
    );
    expect((await queue()).progress[departureId]).toEqual({
      open: 2,
      overdue: 0,
    });
    const remit = await fetch(base + '/' + trip + '/tasks/new', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transactionId: extra?.transactionId,
        kind: 'remittance',
        bookingId: saved.id,
        amountVnd: 300_000,
        operatorId: '123456781234567812345678',
        dueDate: '2030-01-15',
        content: 'Supplement',
        party: 'Cashier',
      }),
    });
    expect(remit.status).toBe(204);
    expect((await voidCashForRefund(supplement.paymentId)).status).toBe(200);
    await waitForKafka(async () => (await tasks()).cashReceipts.length === 1);
    expect((await queue()).progress[departureId]).toEqual({
      open: 2,
      overdue: 0,
    });
    expect((await tasks()).items).toMatchObject([
      { status: 'completed' },
      { status: 'pending', amountVnd: 5_000_000 },
      { status: 'pending', amountVnd: 300_000 },
      { status: 'completed', amountVnd: 0, result: 'receipt_voided' },
    ]);
    const history = await read<BookingHistoryList>(path + '/history');
    const changes = history.items.filter(
      (item) => item.action === 'price_adjusted',
    );
    expect(changes).toHaveLength(2);
    expect(changes).toContainEqual(
      expect.objectContaining({
        actorUserId: 'booking-staff',
        createdAt: now.toISOString(),
        beforeJson: expect.stringContaining('4500000'),
        afterJson: expect.stringContaining('Agreed transfer'),
      }),
    );
  }, 30000);

  it('derives the active booking refund limit from confirmed receipts and effective refunds', async () => {
    const created = await booking.create({
      ...booking.body,
      departureId: await booking.departure(10, '2030-01-12', 5_900_000),
      discountVnd: 11_700_000,
      discountReason: 'Group rate',
    });
    expect(created.status).toBe(201);

    const { id } = (await created.json()) as Booking;
    const path = `bookings/${id}`;
    const request = await create(id, { amount: 10_000_000 });
    expect(request.status).toBe(201);

    const qr = (await request.json()) as Payment;
    await transfer(bank.base, secret, 25501, 'unmatched transfer', 10_000_000);
    expect(await read(path)).toMatchObject({
      paidVnd: 0,
      retainedVnd: 0,
      refundableVnd: 0,
      remainingVnd: 10_000_000,
    });

    await transfer(bank.base, secret, 25502, qr.paymentCode, 10_000_000);
    await waitForKafka(
      async () => (await read<Booking>(path)).paidVnd === 10_000_000,
    );
    expect(await read(path)).toMatchObject({
      retainedVnd: 10_000_000,
      refundableVnd: 0,
      remainingVnd: 0,
      paymentStatus: 'paid',
    });

    const adjusted = await fetch(`${base}/${path}/adjust-price`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        discountVnd: 13_700_000,
        discountReason: 'Revised rate',
      }),
    });
    expect(adjusted.status).toBe(201);
    expect(await read(path)).toMatchObject({
      totalVnd: 8_000_000,
      paidVnd: 10_000_000,
      refundedVnd: 0,
      retainedVnd: 10_000_000,
      refundableVnd: 2_000_000,
      remainingVnd: 0,
      paymentStatus: 'overpaid',
    });

    const recorded = await recordCashRefund(id, 2_000_000);
    expect(recorded.status).toBe(201);
    const refund = (await recorded.json()) as Refund;
    expect(await read(path)).toMatchObject({
      totalVnd: 8_000_000,
      paidVnd: 10_000_000,
      refundedVnd: 2_000_000,
      retainedVnd: 8_000_000,
      refundableVnd: 0,
      remainingVnd: 0,
      paymentStatus: 'paid',
      refundStatus: 'partially_refunded',
    });

    expect(
      (
        await fetch(`${base}/${path}/adjust-price`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            discountVnd: 10_700_000,
            discountReason: 'New rate',
          }),
        })
      ).status,
    ).toBe(201);
    await waitForAdjustment(id);
    const pending = (await (
      await create(id, { amount: 3_000_000 })
    ).json()) as Payment;
    expect(pending.status).toBe('PENDING');
    expect((await voidRefundForEmail(refund.refundId)).status).toBe(200);
    await waitForKafka(
      async () => (await read<Booking>(path)).remainingVnd === 1_000_000,
    );
    await waitForKafka(
      async () =>
        (await read<Payment>(`payments/${pending.paymentId}`)).status ===
        'CANCELLED',
    );
    expect(await read(path)).toMatchObject({ remainingVnd: 1_000_000 });
  });

  it('preserves confirmed deposits as refundable when cancelling an order', async () => {
    const { id, totalVnd } = await makeOrder();
    const path = `bookings/${id}`;
    const receipt = await cash(id, {
      amount: 3_000_000,
      paymentType: 'deposit',
    });
    expect(receipt.status).toBe(201);

    await waitForKafka(
      async () => (await read<Booking>(path)).paidVnd === 3_000_000,
    );
    expect(await read(path)).toMatchObject({
      refundableVnd: 0,
      remainingVnd: totalVnd - 3_000_000,
    });

    expect((await cancelOrder(id, 3_000_000)).status).toBe(201);
    expect(await read(path)).toMatchObject({
      status: 'cancelled',
      paidVnd: 3_000_000,
      refundedVnd: 0,
      retainedVnd: 3_000_000,
      remainingVnd: 0,
      refundableVnd: 3_000_000,
      paymentStatus: 'partial',
      refundStatus: 'not_refunded',
    });

    await booking.postgres.query(
      `INSERT INTO booking_refunds (refund_id, booking_id, amount) VALUES ($1, $2, 3000000)`,
      [randomUUID(), id],
    );
    expect(await read(path)).toMatchObject({
      paidVnd: 3_000_000,
      refundedVnd: 3_000_000,
      retainedVnd: 0,
      remainingVnd: 0,
      refundableVnd: 0,
      paymentStatus: 'partial',
      refundStatus: 'fully_refunded',
    });
  });

  it('lists and opens refund receipts across bookings with refund read access alone', async () => {
    now = new Date('2029-12-01T03:20:00.000Z');
    issuedAt = new Date('2029-12-01T03:20:03.000Z');
    const list = 'payments/refunds/list';
    const get = (path: string, grants = 'UI:dashboard/refunds,refund.read') =>
      fetch(`${base}/${path}`, { headers: { 'x-test-only': grants } });
    const scopedList = list + '?createdBy=refund-list-staff';
    const empty = await get(scopedList);

    expect(empty.status).toBe(200);
    const initial = (await empty.json()) as { createdByOptions: string[] };
    expect(initial).toMatchObject({
      items: [],
      total: 0,
    });
    expect(initial.createdByOptions).not.toContain('refund-list-staff');

    async function record(occurredAt: string) {
      const order = await makeOrder();
      expect(
        (await cash(order.id, { amount: 3_000_000, paymentType: 'deposit' }))
          .status,
      ).toBe(201);
      await waitForKafka(
        async () =>
          (await read<Booking>(`bookings/${order.id}`)).paidVnd === 3_000_000,
      );
      expect((await cancelOrder(order.id, 3_000_000)).status).toBe(201);

      const response = await fetch(`${base}/payments/refunds`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': randomUUID(),
          'x-test-actor': 'refund-list-staff',
        },
        body: JSON.stringify({
          bookingId: order.id,
          amount: 2_000_000,
          method: 'cash',
          reason: 'booking_cancelled',
          occurredAt,
        }),
      });

      expect(response.status).toBe(201);

      const refund = (await response.json()) as Refund;

      return {
        ...refund,
        customerName: order.name,
        tourTitle: order.tourTitle,
      };
    }

    const recent = await record('2029-12-01T03:20:02.000Z');
    const earlier = await record('2029-12-01T03:20:01.000Z');
    const firstPage = await get(`${scopedList}&page=1&limit=1`);
    const secondPage = await get(`${scopedList}&page=2&limit=1`);
    const createdByOptions = [
      ...initial.createdByOptions,
      'refund-list-staff',
    ].sort();
    const detailPath = `payments/refunds/${recent.refundId}`;
    const detail = await get(detailPath);

    expect(firstPage.status).toBe(200);
    expect(await firstPage.json()).toEqual({
      items: [recent],
      total: 2,
      createdByOptions,
    });
    expect(secondPage.status).toBe(200);
    expect(await secondPage.json()).toEqual({
      items: [earlier],
      total: 2,
      createdByOptions,
    });
    expect(detail.status).toBe(200);
    expect(await detail.json()).toEqual(recent);
    expect((await get(`${list}?limit=101`)).status).toBe(400);
    expect((await get(list, 'UI:dashboard/refunds')).status).toBe(403);
    expect((await get(detailPath, 'UI:dashboard/refunds')).status).toBe(403);
    expect(
      (await get(`payments/refunds?bookingId=${recent.bookingId}`)).status,
    ).toBe(403);
    expect(
      (
        await fetch(`${base}/payments/refunds`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': randomUUID(),
            'x-test-only': 'UI:dashboard/refunds,refund.read',
          },
          body: JSON.stringify({
            bookingId: recent.bookingId,
            amount: 1,
            method: 'cash',
            reason: 'booking_cancelled',
          }),
        })
      ).status,
    ).toBe(403);
  });

  it('searches refund receipts and combines Vietnam payout dates and filters before pagination', async () => {
    now = new Date('2029-11-30T16:00:00.000Z');
    issuedAt = now;
    const phoneNumber = '0901234567';
    const order = await makeOrder(booking.tourId, phoneNumber);
    expect(
      (
        await cash(order.id, {
          amount: 3_000_000,
          paymentType: 'deposit',
          occurredAt: '2029-11-30T16:00:00.000Z',
        })
      ).status,
    ).toBe(201);
    await waitForKafka(
      async () =>
        (await read<Booking>('bookings/' + order.id)).paidVnd === 3_000_000,
    );
    expect((await cancelOrder(order.id, 3_000_000)).status).toBe(201);

    now = new Date('2029-12-02T06:00:00.000Z');
    issuedAt = now;

    const bankReference = 'RF-BANK-' + randomUUID();
    async function record(
      occurredAt: string,
      fields: Record<string, string | number> = {},
      actor = 'refund-finance',
    ) {
      const response = await fetch(base + '/payments/refunds', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': randomUUID(),
          'x-test-actor': actor,
        },
        body: JSON.stringify({
          bookingId: order.id,
          amount: 100_000,
          method: 'transfer',
          reason: 'booking_cancelled',
          occurredAt,
          ...fields,
        }),
      });

      expect(response.status).toBe(201);

      return response.json() as Promise<Refund>;
    }

    const previousDay = await record('2029-11-30T16:59:59.999Z');
    const first = await record('2029-11-30T17:00:00.000Z', {
      amount: 200_000,
      bankReference,
    });
    const last = await record('2029-12-01T16:59:59.999Z');
    const nextDay = await record('2029-12-01T17:00:00.000Z');
    const voided = await record('2029-12-01T06:00:00.000Z');
    await record('2029-12-01T07:00:00.000Z', { method: 'cash' });
    await record('2029-12-01T08:00:00.000Z', { reason: 'departure_changed' });
    await record('2029-12-01T09:00:00.000Z', {}, 'refund-counter');

    const voidResponse = await fetch(
      base + '/payments/refunds/' + voided.refundId + '/void',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Duplicate entry' }),
      },
    );
    expect(voidResponse.status).toBe(200);

    async function query(filters: Record<string, string>) {
      return fetch(
        base + '/payments/refunds/list?' + new URLSearchParams(filters),
        {
          headers: { 'x-test-only': 'UI:dashboard/refunds,refund.read' },
        },
      );
    }

    const common = {
      search: phoneNumber,
      occurredFrom: '2029-12-01',
      occurredTo: '2029-12-01',
      status: 'active',
      method: 'transfer',
      reason: 'booking_cancelled',
      createdBy: 'refund-finance',
      limit: '1',
    };
    const pageOne = await query({ ...common, page: '1' });

    expect(pageOne.status).toBe(200);
    const firstPage = (await pageOne.json()) as { items: Refund[] };
    expect(firstPage).toMatchObject({
      items: [{ refundId: last.refundId, customerName: order.name }],
      total: 2,
      createdByOptions: expect.arrayContaining([
        'refund-counter',
        'refund-finance',
      ]),
    });
    expect(firstPage.items).toHaveLength(1);
    expect(JSON.stringify(firstPage)).not.toContain(phoneNumber);

    const pageTwo = await query({ ...common, page: '2' });
    expect(await pageTwo.json()).toMatchObject({
      items: [{ refundId: first.refundId }],
      total: 2,
    });
    const pageThree = await query({ ...common, page: '3' });
    expect(await pageThree.json()).toMatchObject({ items: [], total: 2 });

    for (const [sortOrder, firstId, secondId] of [
      ['asc', last.refundId, first.refundId],
      ['desc', first.refundId, last.refundId],
    ]) {
      const sort = { sortBy: 'amount', sortOrder };
      const firstSortedPage = await query({ ...common, ...sort, page: '1' });
      const secondSortedPage = await query({ ...common, ...sort, page: '2' });

      expect(firstSortedPage.status).toBe(200);
      expect(await firstSortedPage.json()).toMatchObject({
        items: [{ refundId: firstId }],
        total: 2,
      });
      expect(await secondSortedPage.json()).toMatchObject({
        items: [{ refundId: secondId }],
        total: 2,
      });
    }

    expect((await query({ sortBy: 'customerName' })).status).toBe(400);
    expect(
      (await query({ sortBy: 'amount', sortOrder: 'invalid' })).status,
    ).toBe(400);

    const cancelled = await query({ ...common, status: 'voided' });
    expect(await cancelled.json()).toMatchObject({
      items: [{ refundId: voided.refundId }],
      total: 1,
    });

    for (const [search, refundId] of [
      [bankReference.toLowerCase(), first.refundId],
      [previousDay.code, previousDay.refundId],
      [nextDay.code, nextDay.refundId],
    ]) {
      const response = await query({ search });
      expect(await response.json()).toMatchObject({
        items: [{ refundId }],
        total: 1,
      });
    }

    for (const search of [order.code, order.name.toUpperCase()]) {
      const response = await query({ ...common, search });
      expect(await response.json()).toMatchObject({
        items: [{ refundId: last.refundId }],
        total: 2,
      });
    }

    const empty = await query({ ...common, search: 'RF-NO-MATCH' });
    expect(await empty.json()).toMatchObject({ items: [], total: 0 });
    expect(
      (await query({ occurredFrom: '2029-12-02', occurredTo: '2029-12-01' }))
        .status,
    ).toBe(400);
  });

  async function cancelDeparture(departureId: string) {
    const root = 'departure-operations/' + departureId;
    const { impactRevision } = await read<CancellationImpact>(
      root + '/cancellation',
    );
    const result = await fetch(base + '/' + root + '/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        impactRevision,
        reason: 'weather',
        explanation: 'Storm',
      }),
    });

    expect(result.status).toBe(204);
  }

  async function moveToReplacement(id: string, sourceDepartureId: string) {
    const departureId = await booking.departure(10, '2030-02-12', 5_900_000);
    const move = await fetch(base + '/bookings/' + id + '/change-departure', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sourceDepartureId,
        departureId,
        expectedTotalVnd: 21_700_000,
        expectedDepartureDate: '2030-02-12',
        reason: 'Replacement',
      }),
    });

    expect(move.status).toBe(201);

    return departureId;
  }

  async function retrySync(
    run: { id: string; revision: number } | null | undefined,
    step: string,
  ) {
    if (!run) {
      throw new Error('Missing blocked saga');
    }

    const response = await fetch(`${base}/sagas/${run.id}/interventions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'retry',
        step,
        revision: run.revision,
        direction: 'execute',
        reason: 'Recovered connection',
      }),
    });

    expect(response.status).toBe(201);
    await booking.runAnotherSagaWorker();
  }

  it('isolates one failed synchronization among 100 cancellation cases across worker restarts', async () => {
    const departureId = await booking.departure(400, '2030-01-12', 5_900_000);
    const input = { ...booking.body, departureId };
    const affected = (await (await booking.create(input)).json()) as Booking;
    const qr = (await (await create(affected.id)).json()) as Payment;

    for (let i = 1; i < 100; i++) {
      expect((await booking.create(input)).status).toBe(201);
    }

    await booking.stopSagaWorker();
    await kafka.closeApp(adjustments);
    let rejecting = true;

    try {
      await cancelDeparture(departureId);
      const cancellation = await booking.activeCancellation(departureId);

      await waitForKafka(async () => {
        await booking.runAnotherSagaWorker();

        return (await cancellation.parent())?.pendingChildren === 1;
      });

      const completed = (await cancellation.children()).filter(
        (child) => child.status === 'succeeded',
      );

      expect(completed).toHaveLength(99);
      expect(await cancellation.parent()).toMatchObject({
        status: 'waiting',
        pendingChildren: 1,
      });
      expect((await booking.create(input)).status).toBe(400);

      for (let attempt = 1; attempt <= 10; attempt++) {
        now = new Date(now.getTime() + 60_000);
        await booking.runAnotherSagaWorker();
      }

      const children = await cancellation.children();

      expect(children.filter((child) => child.status === 'succeeded')).toEqual(
        completed,
      );
      expect(
        children.find((child) => child.childKey === affected.id),
      ).toMatchObject({
        status: 'waiting',
        steps: [
          { status: 'succeeded', attempts: 1 },
          { status: 'waiting', attempts: 1 },
        ],
      });
      expect(await cancellation.parent()).toMatchObject({
        status: 'waiting',
        pendingChildren: 1,
      });
      expect(await read('payments/' + qr.paymentId)).toMatchObject({
        status: 'PENDING',
      });
      expect((await booking.create(input)).status).toBe(400);
      adjustments = await startAdjustmentConsumer(payment);
      rejecting = false;
      await waitForKafka(async () => {
        await booking.runAnotherSagaWorker();

        return (await cancellation.parent())?.status === 'succeeded';
      });
      expect(await cancellation.parent()).toMatchObject({
        status: 'succeeded',
        pendingChildren: 0,
      });
      expect(await read('payments/' + qr.paymentId)).toMatchObject({
        status: 'CANCELLED',
      });
      expect(
        (await cancellation.children()).find(
          (child) => child.childKey === affected.id,
        ),
      ).toMatchObject({
        steps: [
          { status: 'succeeded', attempts: 1 },
          { status: 'succeeded', attempts: 1 },
        ],
      });
    } finally {
      if (rejecting) {
        adjustments = await startAdjustmentConsumer(payment);
      }

      base = await booking.restart();
    }
  }, 60_000);

  it.each(['cancelled', 'moved'])(
    'reconciles a transfer matched before cancellation synchronization once (%s)',
    async (scenario) => {
      const { id, departureId } = await makeOrder();
      const qr = (await (await create(id)).json()) as Payment;
      const moved = scenario === 'moved';
      const transferId = moved ? 19084 : 19083;

      const alerts = () =>
        kafka.messages.filter(
          ({ topic, payload }) =>
            topic === kafka.topics.reconciliationRequired &&
            'paymentId' in payload &&
            payload.paymentId === qr.paymentId,
        );

      if (moved) {
        const confirmation = await fetch(
          base + '/bookings/' + id + '/confirm',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{}',
          },
        );

        expect(confirmation.status).toBe(201);
      }

      await booking.stopSagaWorker();

      try {
        await cancelDeparture(departureId);

        if (moved) {
          await moveToReplacement(id, departureId);
        }

        await transfer(bank.base, secret, transferId, qr.paymentCode);
        await waitForKafka(() =>
          kafka.messages.some(
            ({ key, topic }) =>
              key === qr.paymentId && topic === kafka.topics.succeeded,
          ),
        );
        await waitForReceipts();

        for (let pass = 0; pass < 3; pass++) {
          await booking.runAnotherSagaWorker();
        }

        expect(await read('bookings/' + id)).toMatchObject({
          status: moved ? 'confirmed' : 'cancelled',
          paidVnd: 0,
        });

        await transfer(bank.base, secret, transferId, qr.paymentCode);
        await replayPayment(qr.paymentId);
        await booking.runAnotherSagaWorker();
        await waitForKafka(() => alerts().length > 0);

        expect(
          await read('payments/' + qr.paymentId + '/activity'),
        ).toMatchObject({
          transactions: [
            { status: 'RECONCILIATION_REQUIRED', reason: 'CANCELLED' },
          ],
          history: [
            { action: 'CREATED' },
            { action: 'SUCCEEDED' },
            { action: 'CANCELLED' },
          ],
        });
        expect(
          await read(
            'departure-operations/cases/list?departureId=' + departureId,
          ),
        ).toMatchObject({
          completed: false,
          items: [{ bookingId: id, reconciliationRequired: true }],
        });
        expect(await read('bookings/' + id)).toMatchObject({ paidVnd: 0 });
        expect(alerts()).toHaveLength(1);
      } finally {
        base = await booking.restart();
      }
    },
    60_000,
  );

  it('resumes only the original collection when a replacement departure is also cancelled', async () => {
    const { id, departureId } = await makeOrder();

    const supplement = async () => {
      const response = await create(id, {
        paymentType: 'supplement',
        amount: 3_000_000,
      });

      expect(response.status).toBe(201);

      return response.json() as Promise<Payment>;
    };

    await collectCashForRefund(id, 5_000_000, 'deposit');
    await waitForKafka(
      async () => (await read<Booking>('bookings/' + id)).paidVnd === 5_000_000,
    );
    const originalQr = await supplement();

    await booking.stopSagaWorker();

    try {
      await cancelDeparture(departureId);
      const first = await booking.activeCancellation(departureId);

      await booking.runAnotherSagaWorker();
      await booking.runAnotherSagaWorker();

      expect(await first.children()).toMatchObject([
        {
          childKey: id,
          steps: [{ status: 'succeeded' }, { status: 'waiting', attempts: 1 }],
        },
      ]);

      const target = await moveToReplacement(id, departureId);
      await waitForKafka(
        async () =>
          !(await read<{ updatingFare?: boolean }>('payments/bookings/' + id))
            .updatingFare,
      );
      const replacementQr = await supplement();

      await cancelDeparture(target);
      const second = await booking.activeCancellation(target);
      now = new Date(now.getTime() + 1_000);
      await booking.runAnotherSagaWorker();

      expect(await read('payments/' + originalQr.paymentId)).toMatchObject({
        status: 'CANCELLED',
      });
      expect(await read('payments/' + replacementQr.paymentId)).toMatchObject({
        status: 'PENDING',
      });
      expect(await first.children()).toMatchObject([
        {
          groupKey: departureId,
          childKey: id,
          status: 'succeeded',
          steps: [{ attempts: 1 }, { attempts: 1 }],
        },
      ]);
      expect(await second.parent()).toMatchObject({
        status: 'waiting',
        pendingChildren: 1,
      });

      await booking.runAnotherSagaWorker();
      await booking.runAnotherSagaWorker();

      await waitForKafka(async () => {
        await booking.runAnotherSagaWorker();

        return (await second.parent())?.status === 'succeeded';
      });
      expect(await read('payments/' + replacementQr.paymentId)).toMatchObject({
        status: 'CANCELLED',
      });
      expect(await second.children()).toMatchObject([
        {
          groupKey: target,
          childKey: id,
          status: 'succeeded',
          steps: [{ attempts: 1 }, { attempts: 1 }],
        },
      ]);
      expect(await first.parent()).toMatchObject({ status: 'succeeded' });
      expect(await second.parent()).toMatchObject({ status: 'succeeded' });
      expect(
        await read(
          'departure-operations/cases/list?departureId=' + departureId,
        ),
      ).toMatchObject({
        completed: true,
        items: [{ bookingId: id, outcome: 'changed' }],
      });
      expect(
        await read('departure-operations/cases/list?departureId=' + target),
      ).toMatchObject({
        completed: false,
        items: [{ bookingId: id, status: 'awaiting_contact' }],
      });
    } finally {
      base = await booking.restart();
    }
  }, 20_000);

  it('closes the affected QR through the cancellation worker without reopening the order', async () => {
    const { id, departureId } = await makeOrder();
    const qr = (await (await create(id)).json()) as Payment;

    await cancelDeparture(departureId);
    await waitForKafka(async () => {
      await booking.runAnotherSagaWorker();

      return (
        (await read<Payment>('payments/' + qr.paymentId)).status === 'CANCELLED'
      );
    });

    expect(await read<Booking>('bookings/' + id)).toMatchObject({
      status: 'cancelled',
    });
  });

  it.each([0, 1000000])(
    'caps refunds across a second cancelled departure after returning %i',
    async (returned) => {
      const { id, departureId } = await makeOrder();
      await collectCashForRefund(id, 5000000, 'deposit');
      await waitForKafka(
        async () => (await read<Booking>('bookings/' + id)).paidVnd === 5000000,
      );

      await cancelDeparture(departureId);

      const target = await booking.departure(10, '2030-02-12');
      await booking.postgres.query(
        'UPDATE departures SET price_vnd=2000000 WHERE id=$1',
        [target],
      );
      const move = await fetch(base + '/bookings/' + id + '/change-departure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceDepartureId: departureId,
          departureId: target,
          expectedTotalVnd: 4000000,
          expectedDepartureDate: '2030-02-12',
          reason: 'Replacement',
        }),
      });

      expect(await move.json()).toMatchObject({
        refundableVnd: 1000000,
        status: 'confirmed',
      });

      if (returned) {
        expect((await recordRefundForEmail(id, returned)).status).toBe(201);
      }

      await cancelDeparture(target);
      expect((await cancelOrder(id, 5000000)).status).toBe(201);
      expect((await recordCashRefund(id, 5000001 - returned)).status).toBe(409);
      expect((await recordCashRefund(id, 5000000 - returned)).status).toBe(201);

      for (const trip of [departureId, target]) {
        expect(
          await read('departure-operations/cases/list?departureId=' + trip),
        ).toMatchObject({
          completed: true,
          items: [
            {
              status: 'resolved',
              outcome:
                trip === departureId ? 'changed_refunded' : 'fully_refunded',
              retainedVnd: 0,
            },
          ],
        });
      }
    },
  );

  it.each(['original', 'moved', 'cancelled replacement'])(
    'reopens a case for a late transfer and applies the receipt once (%s)',
    async (scenario) => {
      const moved = scenario !== 'original';
      const { id, departureId } = await makeOrder();
      const qr = (await (await create(id)).json()) as Payment;
      let refundDeparture = departureId;
      const cases = (trip = departureId) =>
        read<CancellationCases>(
          'departure-operations/cases/list?departureId=' + trip,
        );

      if (moved) {
        const confirmation = await fetch(
          base + '/bookings/' + id + '/confirm',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{}',
          },
        );
        expect(confirmation.status).toBe(201);
      }

      await cancelDeparture(departureId);

      if (moved) {
        const target = await booking.departure(10, '2030-02-12', 5900000);
        const move = await fetch(
          base + '/bookings/' + id + '/change-departure',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              sourceDepartureId: departureId,
              departureId: target,
              expectedTotalVnd: 21700000,
              expectedDepartureDate: '2030-02-12',
              reason: 'Replacement',
            }),
          },
        );
        expect(move.status).toBe(201);

        if (scenario === 'cancelled replacement') {
          await cancelDeparture(target);
          expect((await cancelOrder(id, 0)).status).toBe(201);
          refundDeparture = target;
        }
      }

      expect(await cases()).toMatchObject({
        completed: true,
        items: [{ outcome: moved ? 'changed' : 'cancelled_without_refund' }],
      });
      await read('bookings/' + id);
      await waitForKafka(
        async () =>
          (await read<Payment>('payments/' + qr.paymentId)).status ===
          'CANCELLED',
      );

      const transferId =
        scenario === 'cancelled replacement' ? 19082 : moved ? 19081 : 19080;
      await transfer(bank.base, secret, transferId, qr.paymentCode, qr.amount);
      await transfer(bank.base, secret, transferId, qr.paymentCode, qr.amount);
      await waitForKafka(
        async () => (await cases()).items[0].reconciliationRequired === true,
      );
      expect(await cases()).toMatchObject({
        completed: false,
        pending: 1,
        resolved: 0,
      });
      const { transactions } = await read<ListTransactionsResponse>(
        'payments/transactions?status=RECONCILIATION_REQUIRED&search=SB' +
          transferId,
      );
      expect(transactions).toHaveLength(1);
      expect(transactions[0]).toMatchObject({
        candidatePaymentId: qr.paymentId,
        paymentCode: qr.paymentCode,
      });

      const response = await fetch(
        bank.base +
          '/payments/transactions/' +
          transactions[0].transactionId +
          '/confirm',
        {
          method: 'POST',
          headers: {
            Authorization:
              'Bearer ' +
              bank.transactionToken(
                'payment.reconcile',
                randomBytes(12).toString('hex'),
              ),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            paymentId: qr.paymentId,
            reason: 'Verified statement',
          }),
        },
      );

      expect(response.status).toBe(200);

      if (scenario === 'moved') {
        await waitForKafka(
          async () => (await cases()).items[0].status === 'resolved',
        );
        expect(await read('bookings/' + id)).toMatchObject({
          status: 'confirmed',
          remainingVnd: 0,
          refundableVnd: 0,
          paidVnd: qr.amount,
        });

        return;
      }

      await waitForKafka(
        async () =>
          (await read<Booking>('bookings/' + id)).paidVnd === qr.amount,
      );
      expect(await cases(refundDeparture)).toMatchObject({
        completed: false,
        items: [{ status: 'awaiting_refund' }],
      });

      if (moved) {
        expect(await cases()).toMatchObject({
          completed: true,
          items: [{ outcome: 'changed' }],
        });
      }

      expect(await read('bookings/' + id)).toMatchObject({
        status: 'cancelled',
        refundableVnd: qr.amount,
      });
      expect((await recordCashRefund(id, qr.amount)).status).toBe(201);
      expect(await cases(refundDeparture)).toMatchObject({
        completed: true,
        items: [{ outcome: 'fully_refunded' }],
      });
    },
    20_000,
  );

  it('clears the cancellation refund when the only cash receipt is voided', async () => {
    const { id, departureId } = await makeOrder();
    const receipt = await collectCashForRefund(id, 5000000, 'deposit');
    await waitForKafka(
      async () => (await read<Booking>('bookings/' + id)).paidVnd === 5000000,
    );

    expect(
      await read('departure-operations/' + departureId + '/tasks'),
    ).toMatchObject({
      cashReceipts: [
        { bookingId: id, amountVnd: 5000000, holderId: 'booking-staff' },
      ],
    });

    await cancelDeparture(departureId);
    expect((await cancelOrder(id, 5000000)).status).toBe(201);
    expect((await voidCashForRefund(receipt.paymentId)).status).toBe(200);
    await waitForKafka(
      async () => (await read<Booking>('bookings/' + id)).paidVnd === 0,
    );

    expect(
      await read('departure-operations/cases/list?departureId=' + departureId),
    ).toMatchObject({
      completed: true,
      awaitingRefund: 0,
      items: [{ outcome: 'cancelled_without_refund', retainedVnd: 0 }],
    });
  });

  it('tracks partial and overdue refunds on a cancelled departure', async () => {
    const { id, departureId } = await makeOrder();
    await collectCashForRefund(id, 10000000, 'deposit');
    await waitForKafka(
      async () => (await read<Booking>('bookings/' + id)).paidVnd === 10000000,
    );

    await cancelDeparture(departureId);
    expect((await cancelOrder(id, 10000000)).status).toBe(201);

    const cases = () =>
      read<CancellationCases>(
        'departure-operations/cases/list?departureId=' + departureId,
      );
    const { dueAt } = (await cases()).items[0];

    if (!dueAt) {
      throw new Error('Missing refund deadline');
    }

    expect((await recordCashRefund(id, 2000000)).status).toBe(201);
    expect((await recordCashRefund(id, 8000001)).status).toBe(409);

    now = new Date(Date.parse(dueAt) + 1);

    expect(await cases()).toMatchObject({
      items: [
        {
          status: 'awaiting_refund',
          dueAt,
          overdue: true,
          retainedVnd: 8000000,
        },
      ],
    });

    const final = await recordCashRefund(id, 8000000);
    expect(final.status).toBe(201);
    expect(await cases()).toMatchObject({
      completed: true,
      total: 1,
      resolved: 1,
      awaitingRefund: 0,
      pending: 0,
      overdue: 0,
      items: [
        {
          status: 'resolved',
          outcome: 'fully_refunded',
          overdue: false,
          retainedVnd: 0,
        },
      ],
    });
    const { refundId } = (await final.json()) as { refundId: string };

    expect((await voidRefundForEmail(refundId)).status).toBe(200);
    await waitForKafka(
      async () => (await cases()).items[0].status === 'awaiting_refund',
    );
    expect(await cases()).toMatchObject({
      completed: false,
      awaitingRefund: 1,
      overdue: 1,
      pending: 0,
      resolved: 0,
    });
    expect((await recordCashRefund(id, 8000000)).status).toBe(201);
    expect(await cases()).toMatchObject({ completed: true });
    expect((await recordCashRefund(id, 1)).status).toBe(409);
  });

  it('records manual cash refunds against all payments on a cancelled booking', async () => {
    const { id, code, departureId } = await makeOrder();
    const order = `bookings/${id}`;
    const history = `payments/refunds?bookingId=${id}`;

    expect(
      (await cash(id, { amount: 3_000_000, paymentType: 'deposit' })).status,
    ).toBe(201);
    await waitForKafka(
      async () => (await read<Booking>(order)).paidVnd === 3_000_000,
    );

    const qr = (await (
      await create(id, { paymentType: 'supplement', amount: 7_000_000 })
    ).json()) as Payment;
    await transfer(bank.base, secret, 20502, qr.paymentCode, 7_000_000);
    await waitForKafka(
      async () => (await read<Booking>(order)).paidVnd === 10_000_000,
    );
    expect((await cancelOrder(id, 10_000_000)).status).toBe(201);

    const receiptsBefore = await read(`payments/bookings/${id}/requests`);
    const seatsBefore = await seats(departureId);
    const record = (amount: number, deny?: string, fields = {}) =>
      fetch(`${base}/payments/refunds`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': randomUUID(),
          'x-test-actor': 'refund-staff',
          ...(deny && { 'x-test-deny': deny }),
        },
        body: JSON.stringify({
          bookingId: id,
          amount,
          method: 'cash',
          reason: 'booking_cancelled',
          ...fields,
        }),
      });

    for (const grant of ['refund.create', 'booking.get_all', 'payment.read']) {
      expect((await record(1, grant)).status).toBe(403);
    }

    expect(await read(history)).toEqual({ refunds: [] });
    expect((await record(1, undefined, { reason: 'other' })).status).toBe(400);
    const exceeded = await record(10_000_001);

    expect(exceeded.status).toBe(409);
    expect(await exceeded.json()).toMatchObject({
      message: 'REFUND_LIMIT_EXCEEDED:10000000',
    });
    expect((await record(3_000_000)).status).toBe(201);
    const response = await record(5_000_000, undefined, {
      note: 'Retain 2,000,000 by agreement',
    });

    expect(response.status).toBe(201);
    const refund = (await response.json()) as Refund;
    expect(refund).toMatchObject({
      bookingId: id,
      bookingCode: code,
      amount: 5_000_000,
      method: 'cash',
      reason: 'booking_cancelled',
      createdBy: 'refund-staff',
      note: 'Retain 2,000,000 by agreement',
      occurredAt: refund.createdAt,
    });
    expect(refund.code).toMatch(/^RF-/);
    expect(await read(`payments/refunds/${refund.refundId}`)).toMatchObject(
      refund,
    );

    await waitForKafka(
      async () => (await read<Booking>(order)).refundedVnd === 8_000_000,
    );
    expect(await read(order)).toMatchObject({
      status: 'cancelled',
      paidVnd: 10_000_000,
      refundedVnd: 8_000_000,
      retainedVnd: 2_000_000,
      remainingVnd: 0,
      refundableVnd: 2_000_000,
      refundStatus: 'partially_refunded',
    });
    expect((await record(2_000_000)).status).toBe(201);
    expect((await record(1)).status).toBe(409);
    await waitForKafka(
      async () =>
        (await read<Booking>(order)).refundStatus === 'fully_refunded',
    );
    expect(await read<Booking>(order)).toMatchObject({
      refundableVnd: 0,
      remainingVnd: 0,
    });
    expect(await read(history)).toMatchObject({
      refunds: [
        { amount: 2_000_000 },
        { amount: 5_000_000 },
        { amount: 3_000_000 },
      ],
    });
    await waitForKafka(async () => {
      const [committed] = await kafka.admin.fetchOffsets({
        groupId: kafka.groupId('booking'),
        topics: [kafka.topics.refundChanged],
      });

      return Number(committed.partitions[0]?.offset) >= 3;
    }, 20_000);
    expect(await read(`payments/bookings/${id}/requests`)).toEqual(
      receiptsBefore,
    );
    expect(await seats(departureId)).toEqual(seatsBefore);
    expect(
      (
        await fetch(`${base}/${history}`, {
          headers: { 'x-test-deny': 'refund.read' },
        })
      ).status,
    ).toBe(403);
  });

  it('starts only the new refund on a booking that predates Saga tracking', async () => {
    const { id, code } = await makeCancelledRefundOrder();
    const requests = `payments/bookings/${id}/requests`;
    const receipts = await read(requests);
    const runs = `sagas?search=${code}`;
    const first = await recordCashRefund(id, 500_000);
    expect(first.status).toBe(201);
    const previous = (await first.json()) as Refund;
    const topic = kafka.topics.refundChanged;

    await waitForKafka(() =>
      kafka.messages.some(
        (message) =>
          message.topic === topic &&
          'refundId' in message.payload &&
          message.payload.refundId === previous.refundId,
      ),
    );
    await waitForReceipts(topic);
    await booking.postgres.query(
      'UPDATE bookings SET checkout_run_id = NULL WHERE id = $1',
      [id],
    );
    await booking.postgres.query(
      "DELETE FROM saga_runs WHERE state->'input'->>'bookingId' = $1",
      [id],
    );

    base = await booking.restart();
    await booking.runAnotherSagaWorker();
    expect(await read(runs)).toMatchObject({ total: 0 });
    expect(await read(`bookings/${id}`)).toMatchObject({
      paidVnd: 3_000_000,
      refundedVnd: 500_000,
    });

    const next = await recordCashRefund(id, 200_000);
    expect(next.status).toBe(201);
    await booking.runAnotherSagaWorker();
    expect(await read(runs)).toMatchObject({
      total: 1,
      items: [{ name: 'BookingRefundSaga', status: 'completed' }],
    });
    expect(await read(requests)).toEqual(receipts);
    expect(await read(`payments/refunds?bookingId=${id}`)).toMatchObject({
      refunds: [{ amount: 200_000 }, { refundId: previous.refundId }],
    });
    expect(await read(`bookings/${id}`)).toMatchObject({
      paidVnd: 3_000_000,
      refundedVnd: 700_000,
      retainedVnd: 2_300_000,
    });
  }, 20000);

  it('allows a second refund on the same booking while the first Payment reply is in flight', async () => {
    const { id } = await makeCancelledRefundOrder();
    let second: Response | undefined;

    onRefundSaved = async () => {
      second = await recordRefundForEmail(id, 300_000);
    };

    try {
      const first = await recordRefundForEmail(id, 300_000);

      expect(first.status).toBe(201);
      expect(second?.status).toBe(201);
    } finally {
      onRefundSaved = undefined;
    }

    await waitForKafka(
      async () =>
        (await read<Booking>(`bookings/${id}`)).refundedVnd === 600_000,
    );
    expect(await read(`bookings/${id}`)).toMatchObject({
      refundedVnd: 600_000,
      retainedVnd: 2_400_000,
    });
  });

  it('recovers a saved refund after the Payment response is lost before reaching Booking', async () => {
    const { id } = await makeCancelledRefundOrder();
    const key = randomUUID();

    onRefundSaved = async () => {
      throw new Error('Lost Payment response after saving refund');
    };

    const recorded = await recordRefundForEmail(id, 700_000, key);

    expect(onRefundSaved).toBeUndefined();
    expect(recorded.status).toBe(201);
    const refund = (await recorded.json()) as Refund;

    expect(await (await recordRefundForEmail(id, 700_000, key)).json()).toEqual(
      refund,
    );
    expect((await recordRefundForEmail(id, 800_000, key)).status).toBe(409);
    expect(await read(`payments/refunds?bookingId=${id}`)).toEqual({
      refunds: [refund],
    });
    await waitForKafka(
      async () =>
        (await read<Booking>(`bookings/${id}`)).refundedVnd === 700_000,
    );
    expect(await read(`bookings/${id}`)).toMatchObject({
      refundedVnd: 700_000,
      retainedVnd: 2_300_000,
    });
  });

  it.each([1, 10])(
    'preserves the Payment receipt after %i failed attempts to sync Booking',
    async (attempts) => {
      const { id } = await makeCancelledRefundOrder();
      const history = `payments/refunds?bookingId=${id}`;
      const original = now;
      let refund: Refund;
      let inspect: Awaited<ReturnType<typeof booking.activeRefund>>;
      await booking.postgres.query(
        'ALTER TABLE booking_refunds ADD CONSTRAINT reject_sync CHECK (false) NOT VALID',
      );

      try {
        const response = await recordRefundForEmail(id, 700_000);

        expect(response.status).toBe(201);
        refund = (await response.json()) as Refund;
        inspect = await booking.activeRefund(refund.refundId);
        expect(await inspect()).toMatchObject({
          name: 'BookingRefundSaga',
          steps: [{ attempts: 1, status: 'pending' }],
        });
        expect(JSON.stringify(await inspect())).not.toMatch(
          /Internal refund|attachmentIds|bankReference/,
        );
        expect(await read(history)).toEqual({ refunds: [refund] });
        expect(await read(`bookings/${id}`)).toMatchObject({
          refundedVnd: 0,
          retainedVnd: 3_000_000,
        });

        for (let index = 1; index < attempts; index++) {
          now = new Date(now.getTime() + 60_000);
          await booking.runAnotherSagaWorker();
        }
      } finally {
        await booking.postgres.query(
          'ALTER TABLE booking_refunds DROP CONSTRAINT reject_sync',
        );
        now = original;
      }

      if (attempts === 10) {
        expect(await inspect()).toMatchObject({
          status: 'reconciling',
          dueAt: null,
          steps: [{ attempts: 10, status: 'reconciling' }],
        });
        await retrySync(await inspect(), 'syncRefund');
        expect(await inspect()).toMatchObject({
          status: 'succeeded',
          steps: [{ attempts: 11 }],
        });
        expect(await read(`bookings/${id}`)).toMatchObject({
          refundedVnd: 700_000,
          retainedVnd: 2_300_000,
        });
      } else {
        now = new Date(now.getTime() + 1000);
        await booking.runAnotherSagaWorker();
        expect(await inspect()).toMatchObject({
          status: 'succeeded',
          steps: [{ attempts: 2 }],
        });
        expect(await read(`bookings/${id}`)).toMatchObject({
          refundedVnd: 700_000,
          retainedVnd: 2_300_000,
        });
      }

      expect(await read(history)).toEqual({ refunds: [refund] });
    },
  );

  it('limits concurrent refunds and preserves each receipt after a lost response and a payment replay', async () => {
    const { id } = await makeOrder();
    const order = `bookings/${id}`;
    const history = `payments/refunds?bookingId=${id}`;
    const topic = kafka.topics.refundChanged;
    const [{ high: offsetBefore }] = await kafka.admin.fetchTopicOffsets(topic);

    await collectCashForRefund(id, 3_000_000, 'deposit');
    const paymentReceipt = await collectCashForRefund(
      id,
      2_000_000,
      'supplement',
    );
    await waitForKafka(
      async () => (await read<Booking>(order)).paidVnd === 5_000_000,
    );
    expect((await cancelOrder(id, 5_000_000)).status).toBe(201);
    expect(await read(order)).toMatchObject({ refundableVnd: 5_000_000 });

    const record = (actor: string, key: string, amount: number, headers = {}) =>
      fetch(`${base}/payments/refunds`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': key,
          'x-test-actor': actor,
          ...headers,
        },
        body: JSON.stringify({
          bookingId: id,
          amount,
          method: 'cash',
          reason: 'booking_cancelled',
        }),
      });

    const attempts = await Promise.all(
      ['refund-staff-a', 'refund-staff-b'].map((actor) =>
        record(actor, randomUUID(), 4_000_000),
      ),
    );

    const [created, rejected] = attempts.sort((a, b) => a.status - b.status);
    expect([created.status, rejected.status]).toEqual([201, 409]);
    const first = (await created.json()) as Refund;
    expect(await rejected.json()).toMatchObject({
      message: 'REFUND_LIMIT_EXCEEDED:1000000',
    });
    expect(await read(history)).toEqual({ refunds: [first] });

    const actor = 'refund-staff-a';
    const key = randomUUID();
    await expect(
      record(actor, key, 500_000, { 'x-test-drop-response': 'yes' }),
    ).rejects.toThrow();
    expect(
      (await record(actor, key, 500_000, { 'x-test-deny': 'refund.create' }))
        .status,
    ).toBe(403);

    const retries = await Promise.all([
      record(actor, key, 500_000),
      record(actor, key, 500_000),
    ]);

    expect(retries.map(({ status }) => status)).toEqual([201, 201]);
    const second = (await retries[0].json()) as Refund;
    expect(await retries[1].json()).toEqual(second);
    const independent = await record(actor, randomUUID(), 500_000);

    expect(independent.status).toBe(201);
    const third = (await independent.json()) as Refund;
    expect(third.refundId).not.toBe(second.refundId);
    expect(await (await record(actor, key, 500_000)).json()).toEqual(second);

    await waitForKafka(() =>
      kafka.messages.some(
        ({ key, topic }) =>
          key === paymentReceipt.paymentId && topic === kafka.topics.succeeded,
      ),
    );
    await replayPayment(paymentReceipt.paymentId);
    await waitForKafka(async () => {
      const [committed] = await kafka.admin.fetchOffsets({
        groupId: kafka.groupId('booking'),
        topics: [topic],
      });

      return (
        Number(committed.partitions[0]?.offset) >= Number(offsetBefore) + 3
      );
    });

    const { refunds } = await read<{ refunds: Refund[] }>(history);
    expect(refunds).toHaveLength(3);
    expect(refunds).toEqual(expect.arrayContaining([first, second, third]));
    expect(await read(order)).toMatchObject({
      paidVnd: 5_000_000,
      refundedVnd: 5_000_000,
      retainedVnd: 0,
      refundableVnd: 0,
      refundStatus: 'fully_refunded',
    });
  });

  it('records historical refunds against receipts received by the actual refund time in Vietnam', async () => {
    now = issuedAt = new Date('2029-12-10T22:00:00+07:00');
    const { id } = await makeOrder();
    const order = `bookings/${id}`;
    const history = `payments/refunds?bookingId=${id}`;

    now = issuedAt = new Date('2029-12-11T00:05:00+07:00');
    expect(
      (
        await cash(id, {
          amount: 2_000_000,
          paymentType: 'deposit',
          occurredAt: '2029-12-10T23:59:59+07:00',
        })
      ).status,
    ).toBe(201);
    await waitForKafka(
      async () => (await read<Booking>(order)).paidVnd === 2_000_000,
    );

    now = issuedAt = new Date('2029-12-11T23:59:00+07:00');
    const qrResponse = await create(id, {
      paymentType: 'supplement',
      amount: 3_000_000,
    });
    expect(qrResponse.status).toBe(201);
    const qr = (await qrResponse.json()) as Payment;

    now = issuedAt = new Date('2029-12-12T00:05:00+07:00');
    await transfer(
      bank.base,
      secret,
      20504,
      qr.paymentCode,
      3_000_000,
      '2029-12-12T00:00:00+07:00',
    );
    await waitForKafka(
      async () => (await read<Booking>(order)).paidVnd === 5_000_000,
    );
    expect((await cancelOrder(id, 5_000_000)).status).toBe(201);

    now = issuedAt = new Date('2029-12-14T09:30:00+07:00');
    const record = (amount: number, occurredAt: string) =>
      fetch(`${base}/payments/refunds`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': randomUUID(),
          'x-test-actor': 'refund-staff',
        },
        body: JSON.stringify({
          bookingId: id,
          amount,
          method: 'cash',
          reason: 'booking_cancelled',
          occurredAt,
        }),
      });

    const early = await record(4_000_000, '2029-12-11T23:59:59+07:00');
    expect(early.status).toBe(409);
    expect(await early.json()).toMatchObject({
      message: 'REFUND_HISTORICAL_LIMIT_EXCEEDED:2000000',
    });
    const beforeFirstReceipt = await record(1, '2029-12-10T23:59:58+07:00');
    expect(beforeFirstReceipt.status).toBe(409);
    expect(await beforeFirstReceipt.json()).toMatchObject({
      message: 'REFUND_HISTORICAL_LIMIT_EXCEEDED:0',
    });

    const future = await record(4_000_000, '2029-12-15T00:00:00+07:00');
    expect(future.status).toBe(400);
    expect(await future.json()).toMatchObject({
      message: 'REFUND_TIME_IN_FUTURE',
    });

    expect(await read(history)).toEqual({ refunds: [] });
    expect(await read(order)).toMatchObject({ refundableVnd: 5_000_000 });

    const response = await record(4_000_000, '2029-12-13T00:00:00+07:00');
    expect(response.status).toBe(201);
    const refund = (await response.json()) as Refund;
    expect(await read(`payments/refunds/${refund.refundId}`)).toMatchObject({
      amount: 4_000_000,
      occurredAt: '2029-12-12T17:00:00.000Z',
      createdAt: '2029-12-14T02:30:00.000Z',
    });

    const overCurrent = await record(1_000_001, '2029-12-12T00:00:00+07:00');
    expect(overCurrent.status).toBe(409);
    expect(await overCurrent.json()).toMatchObject({
      message: 'REFUND_LIMIT_EXCEEDED:1000000',
    });
    const atFirstReceipt = await record(1_000_000, '2029-12-10T23:59:59+07:00');
    expect(atFirstReceipt.status).toBe(201);
    expect(await atFirstReceipt.json()).toMatchObject({
      occurredAt: '2029-12-10T16:59:59.000Z',
    });

    await waitForKafka(
      async () => (await read<Booking>(order)).refundableVnd === 0,
    );
  });

  it('rejects a backdated refund when it would exceed receipts at a later refund time', async () => {
    now = issuedAt = new Date('2029-12-10T09:00:00+07:00');
    const { id } = await makeOrder();
    const order = `bookings/${id}`;
    const history = `payments/refunds?bookingId=${id}`;

    await collectCashForRefund(id, 5_000_000, 'deposit');
    await waitForKafka(
      async () => (await read<Booking>(order)).paidVnd === 5_000_000,
    );

    now = issuedAt = new Date('2029-12-15T09:00:00+07:00');
    await collectCashForRefund(id, 5_000_000, 'supplement');
    await waitForKafka(
      async () => (await read<Booking>(order)).paidVnd === 10_000_000,
    );
    expect((await cancelOrder(id, 10_000_000)).status).toBe(201);

    const recorded = await recordCashRefund(
      id,
      4_000_000,
      '2029-12-12T09:00:00+07:00',
    );
    expect(recorded.status).toBe(201);
    const refund = (await recorded.json()) as Refund;

    const backdatedAt = '2029-12-11T09:00:00+07:00';
    const rejected = await recordCashRefund(id, 5_000_000, backdatedAt);
    expect(rejected.status).toBe(409);
    expect(await rejected.json()).toMatchObject({
      message: 'REFUND_HISTORICAL_LIMIT_EXCEEDED:1000000',
    });
    expect(await read(history)).toEqual({ refunds: [refund] });

    const accepted = await recordCashRefund(id, 1_000_000, backdatedAt);
    expect(accepted.status).toBe(201);
    expect(await accepted.json()).toMatchObject({
      amount: 1_000_000,
      occurredAt: '2029-12-11T02:00:00.000Z',
    });
  });

  it('records bank transfer refunds and rejects a duplicate bank reference per booking', async () => {
    async function makeCashOrder() {
      const { id } = await makeOrder();
      expect(
        (await cash(id, { amount: 3_000_000, paymentType: 'deposit' })).status,
      ).toBe(201);
      await waitForKafka(
        async () =>
          (await read<Booking>(`bookings/${id}`)).paidVnd === 3_000_000,
      );
      expect((await cancelOrder(id, 3_000_000)).status).toBe(201);

      return id;
    }

    const id = await makeCashOrder();
    const history = `payments/refunds?bookingId=${id}`;
    const payments = `payments/bookings/${id}/requests`;
    const receiptsBefore = await read(payments);
    const record = (
      bankReference?: string,
      bookingId = id,
      key = randomUUID(),
    ) =>
      fetch(`${base}/payments/refunds`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': key,
          'x-test-actor': 'refund-staff',
        },
        body: JSON.stringify({
          bookingId,
          amount: 500_000,
          method: 'transfer',
          reason: 'booking_cancelled',
          bankReference,
        }),
      });

    const withoutReference = await record();
    expect(withoutReference.status).toBe(201);
    expect(await withoutReference.json()).toMatchObject({ method: 'transfer' });

    const attempts = await Promise.all([
      record(' BANK-123 '),
      record('BANK-123'),
    ]);
    const [created, rejected] = attempts.sort((a, b) => a.status - b.status);
    expect(created.status).toBe(201);
    expect(rejected.status).toBe(409);

    const transferRefund = (await created.json()) as Refund;
    expect(await rejected.json()).toMatchObject({
      message: 'REFUND_BANK_REFERENCE_DUPLICATE',
    });
    expect(transferRefund).toMatchObject({
      amount: 500_000,
      method: 'transfer',
      bankReference: 'BANK-123',
    });
    expect(
      await read(`payments/refunds/${transferRefund.refundId}`),
    ).toMatchObject(transferRefund);
    expect((await read<{ refunds: Refund[] }>(history)).refunds).toHaveLength(
      2,
    );
    await waitForKafka(
      async () =>
        (await read<Booking>(`bookings/${id}`)).refundedVnd === 1_000_000,
    );
    expect(await read<Booking>(`bookings/${id}`)).toMatchObject({
      paidVnd: 3_000_000,
      refundableVnd: 2_000_000,
    });

    const differentReferenceKey = randomUUID();
    const differentReference = await record(
      'BANK-124',
      id,
      differentReferenceKey,
    );
    expect(differentReference.status).toBe(201);
    const differentRefund = (await differentReference.json()) as Refund;
    const retried = await record('BANK-124', id, differentReferenceKey);
    expect(retried.status).toBe(201);
    expect(await retried.json()).toMatchObject({
      refundId: differentRefund.refundId,
    });
    expect((await record('BANK-125', id, differentReferenceKey)).status).toBe(
      409,
    );
    expect((await record('BANK-123', await makeCashOrder())).status).toBe(201);

    const voided = await fetch(
      `${base}/payments/refunds/${transferRefund.refundId}/void`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-test-actor': 'refund-supervisor',
        },
        body: JSON.stringify({ reason: 'Incorrect recorded transfer' }),
      },
    );
    expect(voided.status).toBe(200);
    expect((await record('BANK-123')).status).toBe(201);
    expect(await read(payments)).toEqual(receiptsBefore);
  });

  it('voids recorded refunds while retaining their history and restoring the available balance', async () => {
    const { id, departureId } = await makeOrder();
    const order = `bookings/${id}`;

    expect(
      (await cash(id, { amount: 3_000_000, paymentType: 'deposit' })).status,
    ).toBe(201);
    await waitForKafka(
      async () => (await read<Booking>(order)).paidVnd === 3_000_000,
    );
    expect((await cancelOrder(id, 3_000_000)).status).toBe(201);

    const seatsBefore = await seats(departureId);
    async function record(amount: number) {
      const response = await fetch(`${base}/payments/refunds`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': randomUUID(),
          'x-test-actor': 'refund-staff',
        },
        body: JSON.stringify({
          bookingId: id,
          amount,
          method: 'cash',
          reason: 'booking_cancelled',
        }),
      });

      expect(response.status).toBe(201);

      return response.json() as Promise<Refund>;
    }

    const first = await record(2_000_000);
    const second = await record(1_000_000);
    await waitForKafka(
      async () =>
        (await read<Booking>(order)).refundStatus === 'fully_refunded',
    );

    const reason = 'Incorrect recorded amount';
    const voidRefund = (refundId: string, message = reason, deny?: string) =>
      fetch(`${base}/payments/refunds/${refundId}/void`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-test-actor': 'refund-supervisor',
          ...(deny && { 'x-test-deny': deny }),
        },
        body: JSON.stringify({ reason: message }),
      });

    expect(
      (await voidRefund(first.refundId, reason, 'refund.void')).status,
    ).toBe(403);
    expect((await voidRefund(first.refundId, '  ')).status).toBe(400);
    expect((await voidRefund(randomUUID())).status).toBe(404);

    const attempts = await Promise.all([
      voidRefund(first.refundId),
      voidRefund(first.refundId),
    ]);
    expect(attempts.map(({ status }) => status).sort()).toEqual([200, 409]);
    const voided = (await attempts
      .find(({ status }) => status === 200)
      ?.json()) as Refund;
    expect(voided).toMatchObject({
      ...first,
      voidedBy: 'refund-supervisor',
      voidedAt: expect.any(String),
      voidReason: reason,
    });
    expect(await read(`payments/refunds/${first.refundId}`)).toMatchObject(
      voided,
    );

    await waitForKafka(
      async () => (await read<Booking>(order)).refundedVnd === 1_000_000,
    );
    expect(await read(order)).toMatchObject({
      status: 'cancelled',
      paidVnd: 3_000_000,
      retainedVnd: 2_000_000,
      refundableVnd: 2_000_000,
      remainingVnd: 0,
      refundStatus: 'partially_refunded',
    });
    expect((await voidRefund(second.refundId)).status).toBe(200);
    await waitForKafka(
      async () => (await read<Booking>(order)).refundStatus === 'not_refunded',
    );

    const topic = kafka.topics.refundChanged;
    const producerApp = await kafka.startApp([], { mode: 'PRODUCER' });

    try {
      await producerApp.get(KafkaService).publish(
        topic,
        {
          refundId: first.refundId,
          bookingId: id,
          amount: first.amount,
          voided: false,
        },
        { key: id },
      );
      await waitForReceipts(topic);
    } finally {
      await kafka.closeApp(producerApp);
    }

    expect(await read(order)).toMatchObject({
      refundedVnd: 0,
      retainedVnd: 3_000_000,
      refundableVnd: 3_000_000,
      refundStatus: 'not_refunded',
    });
    const replacement = await record(3_000_000);

    expect(replacement.refundId).not.toBe(first.refundId);
    expect(await read(`payments/refunds?bookingId=${id}`)).toMatchObject({
      refunds: [replacement, { ...second, voidReason: reason }, voided],
    });
    expect(await seats(departureId)).toEqual(seatsBefore);
  });

  testRefundBrowser(
    'reopens a refund recorded from the booking in a real browser',
    async () => {
      const order = await makeOrder();

      expect(
        (await cash(order.id, { amount: 3_000_000, paymentType: 'deposit' }))
          .status,
      ).toBe(201);
      await waitForKafka(
        async () =>
          (await read<Booking>(`bookings/${order.id}`)).paidVnd === 3_000_000,
      );
      expect((await cancelOrder(order.id, 3_000_000)).status).toBe(201);

      try {
        await promisify(execFile)(
          process.execPath,
          ['--test', 'test/refund-receipts-browser.test.mjs'],
          {
            cwd: resolve(process.cwd(), '../client'),
            env: {
              ...process.env,
              REFUND_BROWSER_BFF: base,
              REFUND_BROWSER_BOOKING_ID: order.id,
            },
          },
        );
      } catch (error) {
        const failure = error as Error & { stdout?: string; stderr?: string };

        throw new Error(
          `${failure.message}\n${failure.stdout}\n${failure.stderr}`,
          { cause: error },
        );
      }
    },
    240_000,
  );

  if (inbox) {
    it('keeps refund work open until paid, reopens on correction and notifies the linked owner per receipt', async () => {
      now = new Date('2029-12-01T03:20:00.000Z');
      issuedAt = now;
      const owner = 'refund-customer';
      const { id, code } = await makeCancelledRefundOrder(owner);
      const staff = async () =>
        (await inbox.list(base, 'refund-handler')).items.filter(
          (item) => item.target?.id === id && item.type === 'REFUND_REQUIRED',
        );
      const receipts = async () =>
        (await inbox.list(base, owner)).items.filter(
          (item) => item.type === 'REFUND_RECORDED',
        );
      await waitForKafka(async () => (await staff()).length === 1, 15000);
      expect((await staff())[0]).toMatchObject({
        target: { kind: 'BOOKING_REFUND', id },
        data: { bookingCode: code },
      });
      issuedAt = new Date('2029-12-01T03:22:00.000Z');
      expect((await recordRefundForEmail(id, 1000000)).status).toBe(201);
      await waitForKafka(async () => (await receipts()).length === 1);
      expect((await staff())[0].readAt).toBeNull();
      const result = await recordRefundForEmail(id, 2000000);
      expect(result.status).toBe(201);
      const refund = (await result.json()) as Refund;
      await waitForKafka(
        async () =>
          (await receipts()).length === 2 &&
          (await staff())[0].data.workStatus === 'PROCESSED',
      );
      expect(
        (await receipts()).map((item) => item.data.amountVnd).sort(),
      ).toEqual(['1000000', '2000000']);
      expect((await voidRefundForEmail(refund.refundId)).status).toBe(200);
      expect((await voidRefundForEmail(refund.refundId)).status).toBe(409);
      const corrections = async () =>
        (await inbox.list(base, owner)).items.filter(
          (item) => item.type === 'REFUND_VOIDED',
        );
      await waitForKafka(
        async () =>
          (await corrections()).length === 1 && (await staff()).length === 2,
      );
      expect((await corrections())[0].data).toMatchObject({
        bookingCode: code,
        refundId: refund.refundId,
        amountVnd: '2000000',
      });
      expect((await staff()).filter((item) => !item.readAt)).toHaveLength(1);
    }, 45000);
  }

  it('notifies the linked owner once for a recorded refund and once for its correction', async () => {
    now = new Date('2029-12-01T03:20:00.000Z');
    issuedAt = now;
    const { id, code } = await makeCancelledRefundOrder('customer-a');

    issuedAt = new Date('2029-12-01T03:22:00.000Z');
    const key = randomUUID();
    const record = () =>
      recordRefundForEmail(id, 1_000_000, key, {
        occurredAt: '2029-12-01T03:21:00.000Z',
      });
    const response = await record();
    expect(response.status).toBe(201);
    const refund = (await response.json()) as Refund;
    expect(await (await record()).json()).toEqual(refund);

    const link = `${mailer.origin}/vi/account/bookings/${id}`;
    const emails = () => refundEmails(id);
    await waitForKafka(() => emails().length === 1, 10_000);
    const [notice] = emails();
    expect(notice).toMatchObject({
      to: mailer.accountEmail,
      subject: `Đã hoàn tiền cho đơn ${code}`,
    });
    expect(notice.text).toContain('mountain-tour');
    expect(notice.text).toContain('Số tiền vừa hoàn');
    expect(notice.text).toContain('1.000.000');
    expect(notice.text).toContain('Tiền mặt');
    expect(notice.text).toContain('10:21');
    expect(notice.text).toContain('Tổng tiền đã hoàn');
    expect(notice.text).toContain(link);
    expect(notice.text).not.toMatch(/Internal refund|an@example.com/);

    await waitForKafka(async () => {
      const [delivery] = await booking.postgres.query<{ outcome: string }[]>(
        `SELECT outcome FROM booking_email_outbox
         WHERE booking_id = $1 AND event_key = $2`,
        [id, `refund-recorded:${refund.refundId}`],
      );

      return delivery?.outcome === 'sent';
    }, 10_000);

    expect((await voidRefundForEmail(refund.refundId)).status).toBe(200);
    expect((await voidRefundForEmail(refund.refundId)).status).toBe(409);
    await waitForKafka(() => emails().length === 2, 10_000);
    expect(
      mailer.attempts.filter(
        (attempt) => attempt.idempotencyKey === notice.idempotencyKey,
      ).length,
    ).toBeGreaterThanOrEqual(2);
    const [, correction] = emails();
    expect(correction).toMatchObject({
      to: mailer.accountEmail,
      subject: `Đính chính thông báo hoàn tiền cho đơn ${code}`,
    });
    expect(correction.text).not.toContain('Internal void reason');

    const { pathname } = new URL(link);
    const detail = await fetch(`${base}${pathname.slice(3)}?locale=vi`, {
      headers: { 'x-test-actor': 'customer-a' },
    });
    expect(detail.status).toBe(200);
    expect(await detail.json()).toMatchObject({ id, code });
  });

  it('rejects reusing a refund key across bookings for one actor', async () => {
    const first = await makeCancelledRefundOrder();
    const second = await makeCancelledRefundOrder();
    const key = randomUUID();
    expect((await recordRefundForEmail(first.id, 100_000, key)).status).toBe(
      201,
    );
    expect((await recordRefundForEmail(second.id, 100_000, key)).status).toBe(
      409,
    );
  });

  it('shows only effective refund receipt details to the linked booking owner', async () => {
    const contactEmail = mailer.otherAccountEmail;
    const { id } = await makeCancelledRefundOrder('customer-a', contactEmail);
    const endpoint = `${base}/account/bookings/${id}?locale=vi`;
    const open = (actor: string) =>
      fetch(endpoint, {
        headers: { 'x-test-actor': actor, 'x-test-only': 'none' },
      });
    const ownerDetail = async () => {
      const response = await open('customer-a');
      expect(response.status).toBe(200);

      return (await response.json()) as CustomerBookingDetail;
    };

    expect((await open('customer-b')).status).toBe(404);
    expect(await ownerDetail()).toMatchObject({
      email: contactEmail,
      paidVnd: 3_000_000,
      refundedVnd: 0,
      refundStatus: 'not_refunded',
      refunds: [],
    });

    const firstResponse = await recordRefundForEmail(id, 1_000_000);
    expect(firstResponse.status).toBe(201);
    const first = (await firstResponse.json()) as Refund;
    await waitForKafka(
      async () => (await ownerDetail()).refundedVnd === 1_000_000,
    );
    expect(await ownerDetail()).toMatchObject({
      paidVnd: 3_000_000,
      refundedVnd: 1_000_000,
      refundStatus: 'partially_refunded',
    });

    const secondResponse = await recordRefundForEmail(
      id,
      2_000_000,
      randomUUID(),
      {
        method: 'transfer',
        bankReference: 'PRIVATE-BANK-REFERENCE',
      },
    );
    expect(secondResponse.status).toBe(201);
    const second = (await secondResponse.json()) as Refund;
    await waitForKafka(
      async () => (await ownerDetail()).refundedVnd === 3_000_000,
    );

    const fullyRefunded = await ownerDetail();
    const customerReceipt = ({ code, amount, occurredAt, method }: Refund) => ({
      code,
      amountVnd: amount,
      occurredAt,
      method,
    });

    expect(fullyRefunded).toMatchObject({
      paidVnd: 3_000_000,
      refundedVnd: 3_000_000,
      refundStatus: 'fully_refunded',
    });
    expect(fullyRefunded.refunds).toHaveLength(2);
    expect(fullyRefunded.refunds).toEqual(
      expect.arrayContaining([customerReceipt(first), customerReceipt(second)]),
    );
    expect(JSON.stringify(fullyRefunded)).not.toMatch(
      /refundableVnd|retainedVnd|bankReference|PRIVATE-BANK-REFERENCE|Internal refund|createdBy|voidedBy|voidedAt|voidReason|attachments/,
    );
    expect((await open('customer-b')).status).toBe(404);

    expect((await voidRefundForEmail(second.refundId)).status).toBe(200);
    await waitForKafka(
      async () => (await ownerDetail()).refundedVnd === 1_000_000,
    );
    expect(await ownerDetail()).toMatchObject({
      paidVnd: 3_000_000,
      refundedVnd: 1_000_000,
      refundStatus: 'partially_refunded',
      refunds: [customerReceipt(first)],
    });
    expect((await voidRefundForEmail(first.refundId)).status).toBe(200);
    await waitForKafka(async () => (await ownerDetail()).refundedVnd === 0);
    expect(await ownerDetail()).toMatchObject({
      paidVnd: 3_000_000,
      refundedVnd: 0,
      refundStatus: 'not_refunded',
      refunds: [],
    });
  });

  testRefundBrowser(
    'opens the refund notice in a browser for the owner and refreshes after a void',
    async () => {
      const { id } = await makeCancelledRefundOrder(
        'customer-a',
        mailer.otherAccountEmail,
      );
      const response = await recordRefundForEmail(id, 1_000_000);
      expect(response.status).toBe(201);
      const refund = (await response.json()) as Refund;

      await waitForKafka(() => refundEmails(id).length === 1, 10_000);
      const [notice] = refundEmails(id);
      const url = notice.text?.split('\n').at(-1) ?? '';
      expect(new URL(url).pathname).toBe(`/vi/account/bookings/${id}`);

      try {
        await promisify(execFile)(
          process.execPath,
          ['--test', 'test/customer-refund-history-browser.test.mjs'],
          {
            cwd: resolve(process.cwd(), '../client'),
            env: {
              ...process.env,
              REFUND_BROWSER_BFF: base,
              CUSTOMER_REFUND_LINK: url,
              CUSTOMER_REFUND_ID: refund.refundId,
              CUSTOMER_REFUND_CODE: refund.code,
              CUSTOMER_REFUND_OWNER_EMAIL: mailer.accountEmail,
              CUSTOMER_REFUND_CONTACT_EMAIL: mailer.otherAccountEmail,
            },
          },
        );
      } catch (error) {
        const failure = error as Error & { stdout?: string; stderr?: string };

        throw new Error(
          `${failure.message}\n${failure.stdout}\n${failure.stderr}`,
          { cause: error },
        );
      }
    },
    240_000,
  );

  it('suppresses refunds voided before delivery and never mails contact-only bookings', async () => {
    const unlinked = await makeCancelledRefundOrder();
    const linked = await makeCancelledRefundOrder('customer-a');
    await waitForKafka(
      () =>
        mailer.attempts.filter(
          (email) => email.subject === `Đã hủy đơn ${linked.code}`,
        ).length >= 2,
      10_000,
    );

    const paused = mailer.pauseNextOwnerLookup();

    try {
      const response = await recordRefundForEmail(linked.id, 800_000);
      expect(response.status).toBe(201);
      const pending = (await response.json()) as Refund;
      await paused.started;

      expect((await voidRefundForEmail(pending.refundId)).status).toBe(200);
      expect((await recordRefundForEmail(unlinked.id, 700_000)).status).toBe(
        201,
      );
      expect((await recordRefundForEmail(linked.id, 900_000)).status).toBe(201);
    } finally {
      paused.resume();
    }

    await waitForKafka(
      () =>
        refundEmails(linked.id).some((email) =>
          email.text?.includes('900.000'),
        ),
      10_000,
    );
    const refundAttempts = mailer.attempts.filter(
      (email) =>
        (email.text?.includes(linked.id) ||
          email.text?.includes(unlinked.id)) &&
        /hoàn tiền/i.test(email.subject),
    );
    expect(refundAttempts.length).toBeGreaterThan(0);
    expect(
      refundAttempts.every(
        (email) =>
          email.to === mailer.accountEmail && email.text?.includes('900.000'),
      ),
    ).toBe(true);
    expect(refundEmails(unlinked.id)).toEqual([]);
  });

  async function makeCancelledRefundOrder(
    customerUserId?: string,
    email = booking.body.email,
  ) {
    const departureId = await booking.departure();
    const created = await booking.create({
      ...booking.body,
      departureId,
      customerUserId,
      email,
    });
    expect(created.status).toBe(201);
    const { id, code } = (await created.json()) as Booking;

    expect(
      (await cash(id, { amount: 3_000_000, paymentType: 'deposit' })).status,
    ).toBe(201);
    await waitForKafka(
      async () => (await read<Booking>(`bookings/${id}`)).paidVnd === 3_000_000,
    );
    expect((await cancelOrder(id, 3_000_000)).status).toBe(201);

    return { id, code };
  }

  function recordRefundForEmail(
    bookingId: string,
    amount: number,
    key = randomUUID(),
    fields = {},
  ) {
    return fetch(`${base}/payments/refunds`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': key,
      },
      body: JSON.stringify({
        bookingId,
        amount,
        method: 'cash',
        reason: 'other',
        reasonDetail: 'Internal refund reason',
        note: 'Internal refund note',
        ...fields,
      }),
    });
  }

  function voidRefundForEmail(refundId: string) {
    return fetch(`${base}/payments/refunds/${refundId}/void`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Internal void reason' }),
    });
  }

  function refundEmails(bookingId: string) {
    const link = `${mailer.origin}/vi/account/bookings/${bookingId}`;

    return [...mailer.emails.values()].filter(
      (email) => email.text?.includes(link) && /hoàn tiền/i.test(email.subject),
    );
  }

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
      await (await fetch(`${base}/payments/transactions?search=SB1234`)).json(),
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

  it('filters bookings by effective refund status before paging with payment read access', async () => {
    const departureId = await booking.departure(20, '2030-01-12', 5_900_000);
    const expected = [];

    for (const [paidVnd, amount, voided, paymentStatus, refundStatus] of [
      [3_000_000, 1_000_000, true, 'partial', 'not_refunded'],
      [10_000_000, 10_000_000, false, 'paid', 'fully_refunded'],
      [3_000_000, 1_000_000, false, 'partial', 'partially_refunded'],
      [3_000_000, 3_000_000, false, 'partial', 'fully_refunded'],
    ] as const) {
      const created = await booking.create({
        ...booking.body,
        departureId,
        discountVnd: 11_700_000,
        discountReason: 'Group rate',
      });
      expect(created.status).toBe(201);
      const { id } = (await created.json()) as Booking;
      const order = `bookings/${id}`;
      await collectCashForRefund(
        id,
        paidVnd,
        paidVnd === 10_000_000 ? 'full' : 'deposit',
      );
      await waitForKafka(
        async () => (await read<Booking>(order)).paidVnd === paidVnd,
      );
      expect((await cancelOrder(id, paidVnd)).status).toBe(201);

      const recorded = await recordCashRefund(id, amount);
      expect(recorded.status).toBe(201);
      const refund = (await recorded.json()) as Refund;
      await waitForKafka(
        async () => (await read<Booking>(order)).refundedVnd === amount,
      );

      if (voided) {
        expect((await voidRefundForEmail(refund.refundId)).status).toBe(200);
        await waitForKafka(
          async () => (await read<Booking>(order)).refundedVnd === 0,
        );
      }

      expected.push({
        booking: { id, paymentStatus, refundStatus, remainingVnd: 0 },
        refund,
      });
    }

    const query = `bookings?departureId=${departureId}&sortBy=code&sortOrder=asc&limit=1`;
    const get = (path: string, deny?: string) =>
      fetch(`${base}/${path}`, {
        headers: {
          'x-test-only':
            'UI:dashboard/bookings,booking.get_all,UI:dashboard/payments,payment.read',
          ...(deny && { 'x-test-deny': deny }),
        },
      });

    for (const [index, page, total] of [
      [0, 1, 1],
      [1, 1, 2],
      [2, 1, 1],
      [3, 2, 2],
    ] as const) {
      const { booking: item, refund } = expected[index];
      const response = await get(
        `${query}&refundStatus=${item.refundStatus}&page=${page}`,
      );

      expect(response.status).toBe(200);
      const list = await response.json();
      expect(list).toMatchObject({ total, items: [item] });
      expect(JSON.stringify(list)).not.toMatch(
        /refundId|attachments|bankReference|"refunds"/,
      );
      expect(JSON.stringify(list)).not.toContain(refund.refundId);
    }

    expect((await get(`${query}&refundStatus=voided`)).status).toBe(400);

    for (const grant of ['payment.read', 'UI:dashboard/payments']) {
      expect(
        (await get(`${query}&refundStatus=fully_refunded`, grant)).status,
      ).toBe(403);
      const list = await get(query, grant);

      expect(list.status).toBe(200);
      expect(JSON.stringify(await list.json())).not.toMatch(
        /refundStatus|refundedVnd|refundableVnd/,
      );
    }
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

  it('records the active booking overpayment against the current price', async () => {
    const response = await booking.create({
      ...booking.body,
      departureId: await booking.departure(10, '2030-01-12', 5_900_000),
      discountVnd: 11_700_000,
      discountReason: 'Group rate',
    });
    expect(response.status).toBe(201);

    const { id, departureId } = (await response.json()) as Booking;
    const order = `bookings/${id}`;
    const adjust = (discountVnd: number) =>
      fetch(`${base}/${order}/adjust-price`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ discountVnd, discountReason: 'Revised rate' }),
      });
    const record = (amount: number) =>
      fetch(`${base}/payments/refunds`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': randomUUID(),
        },
        body: JSON.stringify({
          bookingId: id,
          amount,
          method: 'cash',
          reason: 'booking_adjusted',
        }),
      });
    const expectLimit = async (amount: number, limit: number) => {
      const refund = await record(amount);

      expect(refund.status).toBe(409);
      expect(await refund.json()).toMatchObject({
        message: `REFUND_LIMIT_EXCEEDED:${limit}`,
      });
    };

    await expectLimit(1, 0);
    expect(
      (await cash(id, { amount: 3_000_000, paymentType: 'deposit' })).status,
    ).toBe(201);
    await waitForKafka(
      async () => (await read<Booking>(order)).paidVnd === 3_000_000,
    );
    await expectLimit(1, 0);
    expect(
      (await cash(id, { amount: 7_000_000, paymentType: 'supplement' })).status,
    ).toBe(201);
    await waitForKafka(
      async () => (await read<Booking>(order)).paidVnd === 10_000_000,
    );
    await expectLimit(1, 0);

    const receipts = `payments/bookings/${id}/requests`;
    const receiptsBefore = await read(receipts);
    const seatsBefore = await seats(departureId);

    expect((await adjust(13_700_000)).status).toBe(201);
    await waitForAdjustment(id);
    expect(await read(order)).toMatchObject({
      paymentStatus: 'overpaid',
      refundableVnd: 2_000_000,
    });
    await expectLimit(2_000_001, 2_000_000);

    expect((await adjust(12_700_000)).status).toBe(201);
    await waitForAdjustment(id);
    await expectLimit(2_000_000, 1_000_000);

    expect((await adjust(13_700_000)).status).toBe(201);
    await waitForAdjustment(id);
    expect((await record(1_000_000)).status).toBe(201);
    expect(await read(order)).toMatchObject({
      paymentStatus: 'overpaid',
      refundableVnd: 1_000_000,
    });
    expect((await record(1_000_000)).status).toBe(201);
    expect(await read(order)).toMatchObject({
      status: 'confirmed',
      paymentStatus: 'paid',
      refundStatus: 'partially_refunded',
      paidVnd: 10_000_000,
      refundedVnd: 2_000_000,
      retainedVnd: 8_000_000,
      remainingVnd: 0,
      refundableVnd: 0,
    });
    expect(await read(receipts)).toEqual(receiptsBefore);
    expect(await seats(departureId)).toEqual(seatsBefore);

    expect((await adjust(12_700_000)).status).toBe(201);
    await waitForAdjustment(id);
    expect(await read(order)).toMatchObject({
      totalVnd: 9_000_000,
      paymentStatus: 'partial',
      remainingVnd: 1_000_000,
    });
    const balance = `payments/bookings/${id}`;
    expect(await read(balance)).toMatchObject({
      paidVnd: 10_000_000,
      remainingVnd: 1_000_000,
    });

    const request = await create(id, { amount: 1_000_000 });
    expect(request.status).toBe(201);
    const qr = (await request.json()) as Payment;

    expect((await adjust(12_200_000)).status).toBe(201);
    await waitForAdjustment(id);
    expect(await read(`payments/${qr.paymentId}/activity`)).toMatchObject({
      history: [
        { action: 'CREATED' },
        { action: 'CANCELLED', reason: 'BOOKING_TOTAL_INCREASED' },
      ],
    });

    const supplement = await create(id, {
      amount: 1_000_000,
      paymentType: 'supplement',
    });
    expect(supplement.status).toBe(201);
    const supplementQr = (await supplement.json()) as Payment;

    expect((await adjust(12_600_000)).status).toBe(201);
    await waitForAdjustment(id);
    expect(await read(balance)).toMatchObject({
      pendingVnd: 1_000_000,
      remainingVnd: 1_100_000,
    });
    expect(await read(`payments/${supplementQr.paymentId}`)).toMatchObject({
      status: 'PENDING',
    });

    expect((await adjust(13_200_000)).status).toBe(201);
    await waitForAdjustment(id);
    expect(await read(`payments/${supplementQr.paymentId}`)).toMatchObject({
      status: 'CANCELLED',
    });
    expect((await adjust(12_700_000)).status).toBe(201);
    await waitForAdjustment(id);
    expect((await cash(id, { amount: 1_000_000 })).status).toBe(201);
    await waitForKafka(
      async () => (await read<Booking>(order)).paidVnd === 11_000_000,
    );
    expect(await read(order)).toMatchObject({
      status: 'confirmed',
      paymentStatus: 'paid',
      refundStatus: 'partially_refunded',
      paidVnd: 11_000_000,
      refundedVnd: 2_000_000,
      retainedVnd: 9_000_000,
      remainingVnd: 0,
      refundableVnd: 0,
    });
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
    await waitForAdjustment(id);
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
    await waitForAdjustment(id);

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
    await waitForAdjustment(id);
    expect(await read(`bookings/${id}`)).toMatchObject({
      paymentStatus: 'partial',
      remainingVnd: 7_000_000,
    });
  });

  it.each([
    [7_000_000, 2_000_000, 0],
    [5_000_000, 0, 0],
    [4_000_000, 0, 1_000_000],
  ])(
    'settles a new fare of %i against the retained deposit without collecting or refunding',
    async (totalVnd, remainingVnd, refundableVnd) => {
      const { id, code } = await makeOrder();
      const deposit = await collectCashForRefund(id, 5_000_000, 'deposit');

      await waitForKafka(
        async () =>
          (await read<Booking>('bookings/' + id)).paidVnd === 5_000_000,
      );

      const departureId = await booking.departure(10, '2030-01-14');

      await booking.postgres.query(
        'UPDATE departures SET price_vnd=$2 WHERE id=$1',
        [departureId, totalVnd / 2],
      );
      await booking.stopSagaWorker();

      try {
        const move = await fetch(`${base}/bookings/${id}/change-departure`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ departureId, reason: 'Rebooked' }),
        });

        expect(move.status).toBe(201);

        const change = await booking.activeDepartureChange(id);

        await booking.runAnotherSagaWorker();
        await waitForAdjustment(id);
        expect(await change()).toMatchObject({ status: 'succeeded' });
        expect(await read('bookings/' + id)).toMatchObject({
          code,
          departureId,
          totalVnd,
          remainingVnd,
          refundableVnd,
          paidVnd: 5_000_000,
          retainedVnd: 5_000_000,
        });
        expect(await read('payments/bookings/' + id)).toMatchObject({
          totalVnd,
          remainingVnd,
          paidVnd: 5_000_000,
          pendingVnd: 0,
        });
        expect(await read('payments/' + deposit.paymentId)).toMatchObject({
          status: 'SUCCEEDED',
          amount: 5_000_000,
        });
      } finally {
        base = await booking.restart();
      }
    },
  );

  it.each([1, 10])(
    'keeps the new seats and blocks collection across %i worker polls while the departure change is waiting',
    async (attempts) => {
      const original = now;
      const order = await makeOrder();
      const { id, code } = order;
      const qr = (await (await create(id)).json()) as Payment;
      const departureId = await booking.departure(10, '2030-01-14', 2_000_000);

      await booking.stopSagaWorker();

      try {
        await kafka.closeApp(adjustments);
        const move = await fetch(`${base}/bookings/${id}/change-departure`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ departureId }),
        });

        expect(move.status).toBe(201);
        await booking.runAnotherSagaWorker();
        const change = await booking.activeDepartureChange(id);

        expect(await change()).toMatchObject({
          steps: [{ attempts: 1, status: 'waiting' }],
        });
        expect(await read('bookings/' + id)).toMatchObject({
          code,
          departureId,
          totalVnd: 17_800_000,
        });
        expect(await read('payments/bookings/' + id)).toMatchObject({
          updatingFare: true,
          remainingVnd: 17_800_000,
        });
        expect(await seats(order.departureId)).toMatchObject({ heldSeats: 0 });
        expect(await seats(departureId)).toMatchObject({ heldSeats: 4 });
        expect((await create(id, { amount: 17_800_000 })).status).toBe(409);

        for (let index = 0; index < attempts; index++) {
          now = new Date(now.getTime() + 60000);
          await booking.runAnotherSagaWorker();
        }

        expect(await change()).toMatchObject({
          status: 'waiting',
          steps: [{ attempts: 1 }],
        });
        adjustments = await startAdjustmentConsumer(payment);
        await waitForKafka(
          async () => (await change())?.status === 'succeeded',
        );
        expect(await change()).toMatchObject({
          status: 'succeeded',
          steps: [{ attempts: 1 }],
        });
        expect(await read('payments/' + qr.paymentId)).toMatchObject({
          status: 'CANCELLED',
        });
        expect(await seats(departureId)).toMatchObject({ heldSeats: 4 });
        expect((await create(id, { amount: 17_800_000 })).status).toBe(201);
      } finally {
        now = original;
        base = await booking.restart();
      }
    },
    20_000,
  );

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
    await waitForKafka(
      async () =>
        !(await read<{ updatingFare?: boolean }>('payments/bookings/' + id))
          .updatingFare,
    );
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
    await waitForKafka(
      async () =>
        !(await read<{ updatingFare?: boolean }>('payments/bookings/' + id))
          .updatingFare,
    );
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
        await kafka.closeApp(adjustments);
        const move = await fetch(
          `${base}/bookings/${order.id}/change-departure`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ departureId }),
          },
        );

        expect(move.status).toBe(201);

        const balance = () =>
          read<{ updatingFare?: boolean }>('payments/bookings/' + order.id);
        expect((await balance()).updatingFare).toBe(true);
        adjustments = await startAdjustmentConsumer(payment);
        await waitForKafka(async () => !(await balance()).updatingFare);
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
      await waitForKafka(
        async () =>
          !(
            await read<{ updatingFare?: boolean }>(
              'payments/bookings/' + order.id,
            )
          ).updatingFare,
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
    expect(await read(`bookings/${order.id}`)).toMatchObject({
      paidVnd: 0,
      retainedVnd: 0,
      refundableVnd: 0,
      remainingVnd: 10_000_000,
    });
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

  async function collectCashForRefund(
    bookingId: string,
    amount: number,
    paymentType: string,
  ) {
    const response = await cash(bookingId, { amount, paymentType });

    expect(response.status).toBe(201);

    return response.json() as Promise<Payment>;
  }

  function recordCashRefund(
    bookingId: string,
    amount: number,
    occurredAt?: string,
  ) {
    return fetch(`${base}/payments/refunds`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': randomUUID(),
        'x-test-actor': 'refund-staff',
        'x-test-only':
          'UI:dashboard/bookings,booking.get_all,UI:dashboard/payments,payment.read,refund.create',
      },
      body: JSON.stringify({
        bookingId,
        amount,
        method: 'cash',
        reason: 'booking_cancelled',
        occurredAt,
      }),
    });
  }

  function voidCashForRefund(paymentId: string) {
    return fetch(`${base}/payments/${paymentId}/void-cash`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-actor': 'cash-supervisor',
        'x-test-only': 'UI:dashboard/payments,payment.read,payment.void_cash',
      },
      body: JSON.stringify({ reason: 'Incorrect cash receipt' }),
    });
  }

  it('blocks a cash void when the replacement receipt arrived after the refund', async () => {
    now = issuedAt = new Date('2029-12-10T09:00:00+07:00');
    const { id } = await makeOrder();
    const order = `bookings/${id}`;
    const first = await collectCashForRefund(id, 5_000_000, 'deposit');
    await waitForKafka(
      async () => (await read<Booking>(order)).paidVnd === 5_000_000,
    );

    now = issuedAt = new Date('2029-12-15T09:00:00+07:00');
    await collectCashForRefund(id, 5_000_000, 'supplement');
    await waitForKafka(
      async () => (await read<Booking>(order)).paidVnd === 10_000_000,
    );
    expect((await cancelOrder(id, 10_000_000)).status).toBe(201);
    expect(
      (await recordCashRefund(id, 4_000_000, '2029-12-12T09:00:00+07:00'))
        .status,
    ).toBe(201);

    const rejected = await voidCashForRefund(first.paymentId);

    expect(rejected.status).toBe(409);
    expect(await rejected.json()).toMatchObject({
      message: 'CASH_VOID_REFUND_BALANCE',
    });
    expect(await read(`payments/${first.paymentId}`)).toMatchObject({
      status: 'SUCCEEDED',
    });
  });

  it('blocks voiding a cash receipt when the remaining payments cannot cover the refund', async () => {
    const { id, departureId } = await makeOrder();
    const order = `bookings/${id}`;
    const history = `payments/refunds?bookingId=${id}`;
    const receipt = await collectCashForRefund(id, 10_000_000, 'deposit');
    const activity = `payments/${receipt.paymentId}/activity`;

    await waitForKafka(
      async () => (await read<Booking>(order)).paidVnd === 10_000_000,
    );
    expect((await cancelOrder(id, 10_000_000)).status).toBe(201);
    const response = await recordCashRefund(id, 8_000_000);

    expect(response.status).toBe(201);
    const refund = (await response.json()) as Refund;
    await waitForKafka(
      async () => (await read<Booking>(order)).refundedVnd === 8_000_000,
    );
    const seatsBefore = await seats(departureId);
    const rejected = await voidCashForRefund(receipt.paymentId);

    expect(rejected.status).toBe(409);
    expect(await rejected.json()).toMatchObject({
      message: 'CASH_VOID_REFUND_BALANCE',
    });
    expect(await read(`payments/${receipt.paymentId}`)).toMatchObject({
      status: 'SUCCEEDED',
    });
    expect(await read(activity)).toMatchObject({
      transactions: [{ amount: 10_000_000, cashVoided: false }],
      history: [{ action: 'CREATED' }, { action: 'SUCCEEDED' }],
    });
    expect(await read(history)).toEqual({ refunds: [refund] });
    expect(await read(order)).toMatchObject({
      status: 'cancelled',
      paidVnd: 10_000_000,
      refundedVnd: 8_000_000,
      retainedVnd: 2_000_000,
      remainingVnd: 0,
    });
    expect(await seats(departureId)).toEqual(seatsBefore);
  });

  it.each([
    { paidVnd: 8_000_000, retainedVnd: 0, refundStatus: 'fully_refunded' },
    {
      paidVnd: 9_000_000,
      retainedVnd: 1_000_000,
      refundStatus: 'partially_refunded',
    },
  ])(
    'voids a cash receipt when $paidVnd in remaining payments covers the refund',
    async ({ paidVnd, retainedVnd, refundStatus }) => {
      const { id, departureId } = await makeOrder();
      const order = `bookings/${id}`;
      const receipt = await collectCashForRefund(id, 10_000_000, 'deposit');

      await waitForKafka(
        async () => (await read<Booking>(order)).paidVnd === 10_000_000,
      );
      const otherReceipt = await collectCashForRefund(
        id,
        paidVnd,
        'supplement',
      );

      await waitForKafka(
        async () =>
          (await read<Booking>(order)).paidVnd === 10_000_000 + paidVnd,
      );
      expect((await cancelOrder(id, 10_000_000 + paidVnd)).status).toBe(201);
      const response = await recordCashRefund(id, 8_000_000);

      expect(response.status).toBe(201);
      const refund = (await response.json()) as Refund;
      await waitForKafka(
        async () => (await read<Booking>(order)).refundedVnd === 8_000_000,
      );
      const seatsBefore = await seats(departureId);
      const voided = await voidCashForRefund(receipt.paymentId);

      expect(voided.status).toBe(200);
      expect(await read(`payments/${receipt.paymentId}`)).toMatchObject({
        status: 'CANCELLED',
      });
      expect(await read(`payments/${otherReceipt.paymentId}`)).toMatchObject({
        status: 'SUCCEEDED',
      });
      expect(await read(`payments/refunds?bookingId=${id}`)).toEqual({
        refunds: [refund],
      });
      await waitForKafka(
        async () => (await read<Booking>(order)).paidVnd === paidVnd,
      );
      expect(await read(order)).toMatchObject({
        status: 'cancelled',
        paidVnd,
        refundedVnd: 8_000_000,
        retainedVnd,
        refundableVnd: retainedVnd,
        refundStatus,
        remainingVnd: 0,
      });
      expect(await seats(departureId)).toEqual(seatsBefore);
    },
  );

  it('serializes voiding a cash receipt with recording a refund from another HTTP session', async () => {
    const { id, departureId } = await makeOrder();
    const order = `bookings/${id}`;
    const receipt = await collectCashForRefund(id, 10_000_000, 'deposit');

    await waitForKafka(
      async () => (await read<Booking>(order)).paidVnd === 10_000_000,
    );
    expect((await cancelOrder(id, 10_000_000)).status).toBe(201);
    const seatsBefore = await seats(departureId);
    const [voided, recorded] = await Promise.all([
      voidCashForRefund(receipt.paymentId),
      recordCashRefund(id, 8_000_000),
    ]);
    const cashVoided = voided.status === 200;
    const paidVnd = cashVoided ? 0 : 10_000_000;
    const refundedVnd = cashVoided ? 0 : 8_000_000;

    expect([voided.status, recorded.status]).toEqual(
      cashVoided ? [200, 409] : [409, 201],
    );
    const refunds = [];

    if (cashVoided) {
      expect(await recorded.json()).toMatchObject({
        message: 'REFUND_LIMIT_EXCEEDED:0',
      });
    } else {
      expect(await voided.json()).toMatchObject({
        message: 'CASH_VOID_REFUND_BALANCE',
      });
      refunds.push(await recorded.json());
    }

    expect(await read(`payments/${receipt.paymentId}`)).toMatchObject({
      status: cashVoided ? 'CANCELLED' : 'SUCCEEDED',
    });
    expect(await read(`payments/refunds?bookingId=${id}`)).toEqual({ refunds });
    await waitForKafka(async () => {
      const balance = await read<Booking>(order);

      return balance.paidVnd === paidVnd && balance.refundedVnd === refundedVnd;
    });
    expect(await read(order)).toMatchObject({
      status: 'cancelled',
      paidVnd,
      refundedVnd,
      retainedVnd: cashVoided ? 0 : 2_000_000,
      remainingVnd: 0,
    });
    expect(await seats(departureId)).toEqual(seatsBefore);
  });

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
    await waitForKafka(
      async () => (await payment.get(qr.paymentId)).status === 'CANCELLED',
    );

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

  it('updates original Vietnam reporting periods and tour ranks after a late refund and its void', async () => {
    const november = '2027-10-31T17:00:00.000Z';
    const december = '2027-11-30T17:00:00.000Z';
    const january = '2027-12-31T17:00:00.000Z';
    const february = '2028-01-31T17:00:00.000Z';
    const overview = (from: string, to: string) =>
      'payments/overview?' +
      new URLSearchParams({ from, to, granularity: 'month' });
    const empty = {
      collectedAmount: 0,
      refundedAmount: 0,
      netAmount: 0,
      buckets: [],
    };

    now = issuedAt = new Date('2027-11-30T23:59:59+07:00');
    const first = await makeOrder();
    await collectCashForRefund(first.id, 10_000_000, 'deposit');
    await waitForKafka(
      async () =>
        (await read<Booking>(`bookings/${first.id}`)).paidVnd === 10_000_000,
    );
    expect((await cancelOrder(first.id, 10_000_000)).status).toBe(201);
    expect(await read(overview(november, december))).toEqual({
      collectedAmount: 10_000_000,
      refundedAmount: 0,
      netAmount: 10_000_000,
      buckets: [{ start: november, amount: 10_000_000 }],
    });

    const tourId = randomUUID();
    await booking.postgres.query(
      'INSERT INTO tours (id, slug) VALUES ($1, $2)',
      [tourId, 'refund-ranking-tour'],
    );
    const second = await makeOrder(tourId);
    await collectCashForRefund(second.id, 4_000_000, 'deposit');
    const bothMonths = tourRanking(november, january);
    const firstTour = { id: booking.tourId, title: 'mountain-tour', image: '' };
    const secondTour = {
      id: tourId,
      title: 'refund-ranking-tour',
      image: '',
      amount: 4_000_000,
    };
    const originalRanking = {
      tours: [{ ...firstTour, amount: 10_000_000 }, secondTour],
    };

    expect(await read(bothMonths)).toEqual(originalRanking);

    now = issuedAt = new Date('2028-01-03T09:00:00+07:00');
    const refund = await recordCashRefund(
      first.id,
      8_000_000,
      '2027-12-01T00:00:00+07:00',
    );
    expect(refund.status).toBe(201);
    const { refundId } = (await refund.json()) as Refund;

    expect(await read(overview(december, january))).toEqual({
      collectedAmount: 0,
      refundedAmount: 8_000_000,
      netAmount: -8_000_000,
      buckets: [{ start: december, amount: -8_000_000 }],
    });
    expect(await read(overview(november, january))).toEqual({
      collectedAmount: 14_000_000,
      refundedAmount: 8_000_000,
      netAmount: 6_000_000,
      buckets: [
        { start: november, amount: 14_000_000 },
        { start: december, amount: -8_000_000 },
      ],
    });
    expect(await read(overview(january, february))).toEqual(empty);
    expect(await read(tourRanking(december, january))).toEqual({
      tours: [{ ...firstTour, amount: -8_000_000 }],
    });
    expect(await read(bothMonths)).toEqual({
      tours: [secondTour, { ...firstTour, amount: 2_000_000 }],
    });

    const voided = await fetch(`${base}/payments/refunds/${refundId}/void`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Incorrect refund receipt' }),
    });
    expect(voided.status).toBe(200);

    expect(await read(overview(november, december))).toEqual({
      collectedAmount: 14_000_000,
      refundedAmount: 0,
      netAmount: 14_000_000,
      buckets: [{ start: november, amount: 14_000_000 }],
    });
    expect(await read(overview(december, january))).toEqual(empty);
    expect(await read(overview(january, february))).toEqual(empty);
    expect(await read(tourRanking(december, january))).toEqual({ tours: [] });
    expect(await read(bothMonths)).toEqual(originalRanking);
  });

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

      expect(await read(previous)).toEqual({
        collectedAmount: 0,
        refundedAmount: 0,
        netAmount: 0,
        buckets: [],
      });
      expect(await read(ranking)).toEqual({ tours: [] });

      const deposit = (await (
        await cash((await makeOrder()).id, {
          paymentType: 'deposit',
          amount: 3_000_000,
        })
      ).json()) as Payment;
      const decemberTotals = (amount: number) => ({
        collectedAmount: amount,
        refundedAmount: 0,
        netAmount: amount,
        buckets: [{ start: '2028-12-30T17:00:00.000Z', amount }],
      });

      expect(await read(previous)).toEqual(decemberTotals(3_000_000));

      now = new Date(january);
      issuedAt = now;
      const januaryOrder = await makeOrder();

      expect((await cash(januaryOrder.id)).status).toBe(201);

      const januaryTotals = {
        collectedAmount: 21_700_000,
        refundedAmount: 0,
        netAmount: 21_700_000,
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
        refundedAmount: 0,
        netAmount: 43_400_000,
        buckets: [
          { start: december, amount: 21_700_000 },
          ...januaryTotals.buckets,
        ],
      });
      expect(
        await read(overview('2028-12-31T16:00:00.000Z', january, 'hour')),
      ).toEqual({
        collectedAmount: 21_700_000,
        refundedAmount: 0,
        netAmount: 21_700_000,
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
      await waitForAdjustment(held.id);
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
      await waitForKafka(
        async () => (await payment.get(qr.paymentId)).status === 'CANCELLED',
      );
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
    const original = now;
    now = new Date(expired.holdExpiresAt);

    try {
      consumer = await startBookingConsumer(
        booking.postgres,
        () => now,
        payment.client,
      );
      await waitForReceipts();
      await waitForAdjustment(unmatched.id);
      await transfer(bank.base, secret, 4004, late.paymentCode);
      expect(await read(`payments/${late.paymentId}/activity`)).toMatchObject({
        transactions: [
          { status: 'RECONCILIATION_REQUIRED', reason: 'CANCELLED' },
        ],
      });

      expect(await read(`bookings/${active.id}`)).toMatchObject({
        status: 'confirmed',
        paidVnd: third.amount,
      });
      expect(await seats(active.departureId)).toMatchObject({
        heldSeats: 0,
        confirmedSeats: 4,
        remainingSeats: 6,
      });

      for (const order of [cancelled, expired, unmatched]) {
        expect(await read<Booking>(`bookings/${order.id}`)).toMatchObject({
          status: 'cancelled',
          paidVnd: 0,
          paymentStatus: 'unpaid',
          remainingVnd: 0,
          cancellationReason:
            order === expired ? 'hold_expired' : 'customer_requested',
        });
        expect(await seats(order.departureId)).toMatchObject({
          heldSeats: 0,
          confirmedSeats: 0,
          remainingSeats: 10,
        });
      }

      for (const qr of [first, second]) {
        await waitForKafka(async () => {
          const { transactions } = await read<ListTransactionsResponse>(
            `payments/${qr.paymentId}/activity`,
          );

          return transactions[0]?.status === 'RECONCILIATION_REQUIRED';
        });
        expect(await read(`payments/${qr.paymentId}/activity`)).toMatchObject({
          transactions: [
            { status: 'RECONCILIATION_REQUIRED', reason: 'CANCELLED' },
          ],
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

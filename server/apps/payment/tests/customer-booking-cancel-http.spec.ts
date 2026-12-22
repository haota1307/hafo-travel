import { randomUUID } from 'node:crypto';

import { status as GrpcStatus } from '@grpc/grpc-js';
import { concatMap, throwError } from 'rxjs';

import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import { CustomerBookingPaymentsController } from '@bff/booking/controllers/customer-booking-payments.controller';
import { PaymentCreateController } from '@bff/payment/controllers/payment-create.controller';
import { PaymentReadController } from '@bff/payment/controllers/payment-read.controller';
import { bookingFixture } from '@bff/test/fixtures/booking.fixture';
import { BookingPaymentController } from '@booking/reservation/controllers/booking-payment.controller';
import { BookingPaymentRepository } from '@booking/reservation/repositories/booking-payment.repository';
import { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';
import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import type {
  Booking,
  BookingDepartureList,
} from '@common/interfaces/grpc/booking/v1/booking';
import type { Payment } from '@common/interfaces/grpc/payment/v1/payment';
import { describePayment, PaymentFixture } from '@payment/test/payment-fixture';

const describeBookingPayment = process.env['BOOKING_TEST_DATABASE_URL']
  ? describePayment
  : describe.skip;

describeBookingPayment('customer cancellation over BFF HTTP', () => {
  const booking = bookingFixture();
  const payment = new PaymentFixture();
  const initialTime = new Date('2029-12-01T03:00:00.000Z');
  let now = initialTime;
  let base: string;
  let failRevision: 'before-payment' | 'after-payment' | undefined;

  beforeAll(async () => {
    payment.clock = { now: () => now };
    await payment.start();
    await booking.initialize();

    const payments = {
      provide: GRPC_SERVICES.PAYMENT_SERVICE,
      useValue: payment.client,
    };
    const failedRevision = () =>
      throwError(() => ({
        code: GrpcStatus.UNAVAILABLE,
        details: 'Payment revision response unavailable',
      }));
    const bookingPayments = {
      ...payments,
      useValue: {
        getService: () => ({
          ...payment.rpc,
          reviseBookingCollections: (
            ...args: Parameters<typeof payment.rpc.reviseBookingCollections>
          ) => {
            const failure = failRevision;
            failRevision = undefined;

            if (failure === 'before-payment') {
              return failedRevision();
            }

            const result = payment.rpc.reviseBookingCollections(...args);

            if (failure === 'after-payment') {
              return result.pipe(concatMap(failedRevision));
            }

            return result;
          },
        }),
      },
    };
    base = await booking.start({
      now: () => now,
      permissions: (request) =>
        request.get('x-test-actor')
          ? []
          : [
              'UI:dashboard/bookings',
              'UI:dashboard/payments',
              'booking.create',
              'booking.get_all',
              'booking.confirm',
              'booking.cancel',
              'booking.adjust_price',
              'payment.create',
              'payment.read',
            ],
      rpc: {
        controllers: [BookingPaymentController],
        providers: [
          bookingPayments,
          BookingPaymentRepository,
          BookingPaymentService,
        ],
      },
      http: {
        controllers: [
          CustomerBookingsController,
          CustomerBookingPaymentsController,
          PaymentCreateController,
          PaymentReadController,
        ],
        providers: [payments],
      },
    });
  }, 20_000);

  beforeEach(() => {
    now = initialTime;
    failRevision = undefined;
  });

  afterAll(async () => {
    await booking.close();
    await payment.close();
  }, 20_000);

  async function makeOrder(input: Record<string, unknown> = {}, date?: string) {
    const departureId = await booking.departure(4, date);
    const response = await booking.create({
      ...booking.body,
      departureId,
      customerUserId: 'owner',
      ...input,
    });

    expect(response.status).toBe(201);

    return response.json() as Promise<Booking>;
  }

  async function issue(order: Booking) {
    const response = await fetch(`${base}/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': randomUUID(),
      },
      body: JSON.stringify({ bookingId: order.id, amount: order.totalVnd }),
    });

    expect(response.status).toBe(201);

    return response.json() as Promise<Payment>;
  }

  function cancel(
    id: string,
    actor = 'owner',
    input: Record<string, unknown> = { reason: 'customer_requested' },
    headers: Record<string, string> = {},
  ) {
    return fetch(`${base}/account/bookings/${id}/cancel?locale=en`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-actor': actor,
        ...headers,
      },
      body: JSON.stringify(input),
    });
  }

  async function read<T>(path: string, actor?: string) {
    const response = await fetch(`${base}/${path}`, {
      headers: actor ? { 'x-test-actor': actor } : undefined,
    });

    expect(response.status).toBe(200);

    return response.json() as Promise<T>;
  }

  it('releases the seats once, closes the dashboard QR and lists the booking as cancelled', async () => {
    const order = await makeOrder();
    const qr = await issue(order);
    const detail = `account/bookings/${order.id}?locale=en`;

    expect(
      (
        await cancel(order.id, 'other-customer', {
          reason: 'customer_requested',
          customerUserId: 'owner',
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await cancel(
          order.id,
          'owner',
          { reason: 'customer_requested' },
          {
            'x-test-unauthenticated': '1',
          },
        )
      ).status,
    ).toBe(401);
    expect((await cancel(order.id, 'owner', {})).status).toBe(400);
    expect(
      (await cancel(order.id, 'owner', { reason: 'departure_cancelled' }))
        .status,
    ).toBe(400);
    expect(await read(detail, 'owner')).toMatchObject({ status: 'pending' });

    const results = await Promise.all([cancel(order.id), cancel(order.id)]);

    expect(results.map((response) => response.status).sort()).toEqual([
      204, 409,
    ]);
    expect((await cancel(order.id)).status).toBe(409);
    expect(await read(`payments/${qr.paymentId}`)).toMatchObject({
      status: 'CANCELLED',
    });
    expect(await read(detail, 'owner')).toMatchObject({
      status: 'cancelled',
      history: [{ action: 'created' }, { action: 'cancelled' }],
    });
    expect(await read('account/bookings?locale=en', 'owner')).toMatchObject({
      items: [{ id: order.id, status: 'cancelled' }],
    });
    expect(
      (await read<BookingDepartureList>('bookings/departures')).items.find(
        ({ id }) => id === order.departureId,
      ),
    ).toMatchObject({ heldSeats: 0, confirmedSeats: 0, remainingSeats: 4 });
  });

  it('rejects cancellation if Payment has received money before Booking sees the receipt', async () => {
    const order = await makeOrder();
    const qr = await issue(order);

    now = new Date('2029-12-01T03:01:00.000Z');
    await payment.receive(
      payment.transfer(qr, { occurredAt: now.toISOString() }),
    );

    expect((await cancel(order.id)).status).toBe(409);
    expect(await read(`payments/${qr.paymentId}`)).toMatchObject({
      status: 'SUCCEEDED',
    });
    expect(
      await read(`account/bookings/${order.id}?locale=en`, 'owner'),
    ).toMatchObject({
      status: 'pending',
      history: [{ action: 'created' }],
    });
  });

  it('keeps the booking cancelled when the Payment close response is lost', async () => {
    const order = await makeOrder();
    const qr = await issue(order);
    const path = `account/bookings/${order.id}`;

    failRevision = 'after-payment';
    expect((await cancel(order.id)).status).toBe(204);
    expect(await read(`${path}?locale=en`, 'owner')).toMatchObject({
      status: 'cancelled',
      history: [{ action: 'created' }, { action: 'cancelled' }],
    });
    expect(await read(`payments/${qr.paymentId}`)).toMatchObject({
      status: 'CANCELLED',
    });
    expect(await read(`${path}/payments/current`, 'owner')).toMatchObject({
      canCreate: false,
    });

    await read(`bookings/${order.id}`);

    expect(await read(`payments/${qr.paymentId}`)).toMatchObject({
      status: 'CANCELLED',
    });
    expect(await read(`${path}?locale=en`, 'owner')).toMatchObject({
      status: 'cancelled',
      history: [{ action: 'created' }, { action: 'cancelled' }],
    });
  });

  it('keeps a submitted request locked and retries closing its QR when Payment is unavailable', async () => {
    const order = await makeOrder();
    const qr = await issue(order);
    const confirmed = await fetch(`${base}/bookings/${order.id}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    expect(confirmed.status).toBe(201);

    failRevision = 'before-payment';
    const path = `account/bookings/${order.id}`;
    const response = await fetch(`${base}/${path}/cancellation-request`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-actor': 'owner',
      },
      body: JSON.stringify({ reason: 'customer_requested' }),
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      customerRequest: { type: 'cancellation', status: 'pending' },
    });
    expect(await read(`${path}/payments/current`, 'owner')).toMatchObject({
      canCreate: false,
    });
    expect(await read(`payments/${qr.paymentId}`)).toMatchObject({
      status: 'PENDING',
    });

    await read(`bookings/${order.id}`);

    expect(await read(`payments/${qr.paymentId}`)).toMatchObject({
      status: 'CANCELLED',
    });
  });

  it.each(['cancellation', 'departure-change'])(
    'closes the open QR until a pending %s request is withdrawn',
    async (type) => {
      const order = await makeOrder();
      const confirmed = await fetch(`${base}/bookings/${order.id}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      expect(confirmed.status).toBe(201);

      const path = `account/bookings/${order.id}`;
      const key = randomUUID();
      const acting = (section: string, body: unknown, idempotencyKey = key) =>
        fetch(`${base}/${path}/${section}?locale=en`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-test-actor': 'owner',
            'Idempotency-Key': idempotencyKey,
          },
          body: JSON.stringify(body),
        });
      const qr = await issue(order);
      const response =
        type === 'cancellation'
          ? await acting('cancellation-request', {
              reason: 'customer_requested',
            })
          : await acting('departure-change-request', {
              departureId: await booking.departure(4, '2030-01-13'),
              expectedDepartureDate: '2030-01-13',
              expectedTotalVnd: order.totalVnd,
              expectedPriceDifferenceVnd: 0,
            });
      expect(response.status).toBe(201);
      const { customerRequest } = (await response.json()) as {
        customerRequest: { id: string };
      };

      expect(await read(`payments/${qr.paymentId}`)).toMatchObject({
        status: 'CANCELLED',
      });
      expect(await read(`${path}/payments/current`, 'owner')).toMatchObject({
        canCreate: false,
      });
      expect((await acting('payments', { choice: 'full' })).status).toBe(409);

      expect(
        (await acting(`requests/${customerRequest.id}/withdraw`, {})).status,
      ).toBe(201);
      expect(await read(`${path}/payments/current`, 'owner')).toMatchObject({
        canCreate: true,
      });
      const replacement = await acting(
        'payments',
        { choice: 'full' },
        randomUUID(),
      );
      expect(replacement.status).toBe(201);
      expect(await replacement.json()).toMatchObject({
        payment: { status: 'PENDING', amountVnd: order.totalVnd },
      });
    },
  );

  it.each([
    ['cancellation', 'approved'],
    ['departure-change', 'rejected'],
  ])(
    'keeps staff collection and direct cancellation available during a %s request',
    async (type, expectedStatus) => {
      const order = await makeOrder();
      const confirmed = await fetch(`${base}/bookings/${order.id}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      expect(confirmed.status).toBe(201);

      const path = `account/bookings/${order.id}`;
      const request = await fetch(`${base}/${path}/${type}-request`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-test-actor': 'owner',
        },
        body: JSON.stringify(
          type === 'cancellation'
            ? { reason: 'customer_requested' }
            : {
                departureId: await booking.departure(4, '2030-01-13'),
                expectedDepartureDate: '2030-01-13',
                expectedTotalVnd: order.totalVnd,
                expectedPriceDifferenceVnd: 0,
              },
        ),
      });
      expect(request.status).toBe(201);
      const qr = await issue(order);
      expect(await read(`${path}/payments/current`, 'owner')).toMatchObject({
        canCreate: false,
      });

      const cancelled = await fetch(`${base}/bookings/${order.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'departure_cancelled' }),
      });
      expect(cancelled.status).toBe(201);
      expect(await read(`payments/${qr.paymentId}`)).toMatchObject({
        status: 'CANCELLED',
      });
      expect(await read(`${path}?locale=en`, 'owner')).toMatchObject({
        status: 'cancelled',
        customerRequest: { status: expectedStatus },
      });
    },
  );

  it('serializes a transfer racing direct cancellation', async () => {
    const order = await makeOrder();
    const qr = await issue(order);

    now = new Date('2029-12-01T03:01:00.000Z');
    const [response] = await Promise.all([
      cancel(order.id),
      payment.receive(payment.transfer(qr, { occurredAt: now.toISOString() })),
    ]);

    expect([204, 409]).toContain(response.status);
    const cancelled = response.status === 204;

    const { status } = await read<Payment>(`payments/${qr.paymentId}`);

    expect(cancelled ? ['CANCELLED', 'SUCCEEDED'] : ['SUCCEEDED']).toContain(
      status,
    );
    expect(
      await read(`account/bookings/${order.id}?locale=en`, 'owner'),
    ).toMatchObject({
      status: cancelled ? 'cancelled' : 'pending',
    });
    expect(
      await read(`account/bookings/${order.id}/payments/current`, 'owner'),
    ).toMatchObject({
      canCreate: false,
    });
  });

  it('blocks a free confirmed booking and a confirmed booking without payment', async () => {
    const free = await makeOrder({
      discountVnd: 15_800_000,
      discountReason: 'Free tour',
    });
    const priced = await makeOrder();
    const confirmation = await fetch(
      `${base}/bookings/${priced.id}/confirm?locale=en`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      },
    );

    expect(free).toMatchObject({ status: 'confirmed', totalVnd: 0 });
    expect(confirmation.status).toBe(201);

    for (const order of [free, priced]) {
      expect((await cancel(order.id)).status).toBe(409);
      expect(
        await read(`account/bookings/${order.id}?locale=en`, 'owner'),
      ).toMatchObject({
        status: 'confirmed',
        paidVnd: 0,
      });
    }
  });

  it('rejects direct cancellation when a hold expires or the local departure day begins', async () => {
    const expired = await makeOrder();
    const departing = await makeOrder({}, '2029-12-02');

    now = new Date('2029-12-01T17:00:00.000Z');
    expect((await cancel(departing.id)).status).toBe(409);

    now = new Date(expired.holdExpiresAt);
    expect((await cancel(expired.id)).status).toBe(409);
  });
});

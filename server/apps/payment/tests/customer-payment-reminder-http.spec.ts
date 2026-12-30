import { randomUUID } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';

import { CustomerBookingPaymentsController } from '@bff/booking/controllers/customer-booking-payments.controller';
import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import { notificationFixture } from '@bff/test/fixtures/notification.fixture';
import { bookingEmailFixture } from '@bff/test/fixtures/booking-email.fixture';
import { bookingFixture } from '@bff/test/fixtures/booking.fixture';
import { BookingPaymentController } from '@booking/reservation/controllers/booking-payment.controller';
import { BookingPaymentRepository } from '@booking/reservation/repositories/booking-payment.repository';
import { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';
import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import type {
  CustomerBankTransfer,
  CustomerBookingCreationSummary,
  CustomerBookingDetail,
  CustomerPaymentRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';

import {
  kafka,
  startBookingConsumer,
  transfer,
} from '@payment/test/booking-payment.fixture';
import { describePayment, PaymentFixture } from '@payment/test/payment-fixture';
import { PaymentHttpFixture } from '@payment/test/payment-http-fixture';

jest.mock(
  '@booking/reservation/payment-topics',
  () =>
    jest.requireActual('@payment/test/booking-payment.fixture').kafka.topics,
);

const describeBookingPayment = process.env['BOOKING_TEST_DATABASE_URL']
  ? describePayment
  : describe.skip;

describeBookingPayment('Remaining payment reminders through BFF HTTP', () => {
  const booking = bookingFixture();
  const inbox = process.env['NOTIFICATION_TEST_KAFKA_BROKERS']
    ? notificationFixture()
    : undefined;
  const bank = new PaymentHttpFixture();
  const mailer = bookingEmailFixture();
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
  const initialTime = new Date('2030-01-05T03:00:00.000Z');
  let now = initialTime;
  let base: string;
  let consumer: Awaited<ReturnType<typeof startBookingConsumer>>;

  beforeAll(async () => {
    mailer.start();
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
       VALUES ($1, 'en', 1, '{}', '{}', now())`,
      [booking.tourId],
    );
    consumer = await startBookingConsumer(
      booking.postgres,
      () => now,
      payment.client,
    );
    const notifications = await inbox?.initialize();
    await inbox?.publishFrom(booking.postgres);

    base = await booking.start({
      now: () => now,
      permissions: () => [],
      http: {
        ...notifications,
        controllers: [
          ...(notifications?.controllers ?? []),
          CustomerBookingsController,
          CustomerBookingPaymentsController,
        ],
      },
      rpc: {
        controllers: [BookingPaymentController],
        providers: [
          ...mailer.providers,
          { provide: GRPC_SERVICES.PAYMENT_SERVICE, useValue: payment.client },
          BookingPaymentRepository,
          BookingPaymentService,
        ],
      },
    });
    await inbox?.serve(booking.client);
  }, 30_000);

  beforeEach(() => {
    now = initialTime;
  });

  afterAll(async () => {
    await inbox?.close();
    await bank.close();
    await payment.close();
    await kafka.close();
    await booking.close();
    mailer.close();
  }, 20_000);

  function customerPost(path: string, input: Record<string, unknown>) {
    return fetch(`${base}/account/bookings${path}?locale=en`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': randomUUID(),
        'x-test-actor': 'customer-a',
      },
      body: JSON.stringify(input),
    });
  }

  async function createOrder(date: string) {
    const departureId = await booking.departure(10, date);
    await booking.postgres.query(
      'UPDATE departures SET price_vnd = 10000000 WHERE id = $1',
      [departureId],
    );

    const response = await customerPost('', {
      ...booking.body,
      departureId,
      adultCount: 1,
      childCount: 0,
      infantCount: 0,
      phoneNumber: '0901234567',
      expectedAdultPriceVnd: 10_000_000,
    });

    expect(response.status).toBe(201);
    const { booking: order } = (await response.json()) as {
      booking: CustomerBookingCreationSummary;
    };

    return order;
  }

  async function createQr(bookingId: string, choice: 'deposit' | 'full') {
    const response = await customerPost(`/${bookingId}/payments`, { choice });

    expect(response.status).toBe(201);
    const { payment: qr } = (await response.json()) as {
      payment: CustomerPaymentRequest & { transfer: CustomerBankTransfer };
    };

    return qr;
  }

  function subjects(code: string) {
    return [...mailer.emails.values()]
      .filter(({ subject }) => subject.includes(code))
      .map(({ subject }) => subject);
  }

  async function payWhileBookingIsWaiting(
    qr: Awaited<ReturnType<typeof createQr>>,
    transferId: number,
  ) {
    await transfer(
      bank.base,
      secret,
      transferId,
      qr.transfer.content,
      qr.amountVnd,
      now.toISOString(),
    );
    await waitForKafka(() =>
      kafka.messages.some(
        ({ key, topic }) => key === qr.id && topic === kafka.topics.succeeded,
      ),
    );
  }

  async function detail(bookingId: string) {
    const response = await fetch(
      `${base}/account/bookings/${bookingId}?locale=en`,
      { headers: { 'x-test-actor': 'customer-a' } },
    );

    expect(response.status).toBe(200);

    return (await response.json()) as CustomerBookingDetail;
  }

  async function payDeposit(departureDate: string, transferId: number) {
    const order = await createOrder(departureDate);
    const qr = await createQr(order.id, 'deposit');

    now = new Date(now.getTime() + 5 * 60_000);
    await transfer(
      bank.base,
      secret,
      transferId,
      qr.transfer.content,
      3_000_000,
      now.toISOString(),
    );

    await waitForKafka(() =>
      subjects(order.code).includes(
        `Deposit received for booking ${order.code}`,
      ),
    );

    return order;
  }

  it('sends one balance reminder 24 hours before the Vietnam payment deadline', async () => {
    const order = await payDeposit('2030-01-12', 101);
    const departure = `Payment reminder for booking ${order.code}: departure is approaching`;
    const balance = `Payment reminder for booking ${order.code}: balance is due soon`;

    now = new Date('2030-01-10T16:58:59.999Z');
    await waitForKafka(() => subjects(order.code).includes(departure));
    expect(subjects(order.code)).not.toContain(balance);

    if (inbox) {
      const first = await inbox.waitForCount(base, 'customer-a', 3);
      expect(first.items[0].type).toBe('PAYMENT_DEPARTURE_REMINDER');
    }

    now = new Date('2030-01-10T16:59:00.000Z');
    await waitForKafka(() => subjects(order.code).includes(balance));

    if (inbox) {
      const second = await inbox.waitForCount(base, 'customer-a', 4);
      expect(second.items[0]).toMatchObject({
        type: 'PAYMENT_BALANCE_REMINDER',
        data: { deadline: '2030-01-11T16:59:00.000Z' },
        target: { kind: 'CUSTOMER_PAYMENT', id: order.id },
      });
    }

    now = new Date('2030-01-10T17:00:00.000Z');
    await setTimeout(1200);

    expect(
      [...mailer.emails.values()].filter(({ subject }) => subject === balance),
    ).toEqual([
      expect.objectContaining({
        to: mailer.accountEmail,
        text: expect.stringContaining('11/01/2030, 23:59 (Vietnam time)'),
      }),
    ]);
    expect(
      [...mailer.emails.values()].find(({ subject }) => subject === balance)
        ?.text,
    ).toContain(`${mailer.origin}/en/account/bookings/${order.id}`);
  }, 20_000);

  it('skips a due balance reminder when the owner has paid in full and Booking has yet to receive the event', async () => {
    now = new Date('2030-01-20T03:00:00.000Z');
    const order = await payDeposit('2030-01-30', 102);
    const departure = `Payment reminder for booking ${order.code}: departure is approaching`;
    const balance = `Payment reminder for booking ${order.code}: balance is due soon`;

    now = new Date('2030-01-28T16:58:59.999Z');
    await waitForKafka(() => subjects(order.code).includes(departure));

    const qr = await createQr(order.id, 'full');
    await kafka.closeApp(consumer);
    const lookup = mailer.pauseNextOwnerLookup();

    try {
      now = new Date('2030-01-28T16:59:00.000Z');
      await lookup.started;

      try {
        await payWhileBookingIsWaiting(qr, 103);
        expect((await detail(order.id)).remainingVnd).toBe(7_000_000);
      } finally {
        lookup.resume();
      }

      await setTimeout(1200);
      expect(mailer.attempts.map(({ subject }) => subject)).not.toContain(
        balance,
      );
    } finally {
      consumer = await startBookingConsumer(
        booking.postgres,
        () => now,
        payment.client,
      );
    }

    await waitForKafka(() =>
      subjects(order.code).includes(`Booking ${order.code} is paid in full`),
    );
  }, 20_000);

  it('skips a hold reminder when the deposit has arrived and Booking still shows the hold', async () => {
    now = new Date('2030-02-01T03:00:00.000Z');
    const order = await createOrder('2030-02-10');
    const hold = `Payment reminder for booking ${order.code}: hold expires soon`;

    await waitForKafka(() =>
      subjects(order.code).includes(`Booking ${order.code} is on hold`),
    );

    now = new Date('2030-02-01T03:19:00.000Z');
    const qr = await createQr(order.id, 'deposit');
    await kafka.closeApp(consumer);
    const lookup = mailer.pauseNextOwnerLookup();

    try {
      now = new Date('2030-02-01T03:20:00.000Z');
      await lookup.started;

      try {
        await payWhileBookingIsWaiting(qr, 104);
        expect((await detail(order.id)).remainingVnd).toBe(10_000_000);
      } finally {
        lookup.resume();
      }

      await setTimeout(1200);
      expect(mailer.attempts.map(({ subject }) => subject)).not.toContain(hold);
    } finally {
      consumer = await startBookingConsumer(
        booking.postgres,
        () => now,
        payment.client,
      );
    }

    await waitForKafka(() =>
      subjects(order.code).includes(
        `Deposit received for booking ${order.code}`,
      ),
    );
  }, 20_000);
});

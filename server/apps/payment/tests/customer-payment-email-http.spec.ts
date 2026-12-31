import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { CustomerBookingPaymentsController } from '@bff/booking/controllers/customer-booking-payments.controller';
import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import { PaymentCreateController } from '@bff/payment/controllers/payment-create.controller';
import { bookingEmailFixture } from '@bff/test/fixtures/booking-email.fixture';
import { bookingFixture } from '@bff/test/fixtures/booking.fixture';
import { BookingPaymentController } from '@booking/reservation/controllers/booking-payment.controller';
import { BookingPaymentRepository } from '@booking/reservation/repositories/booking-payment.repository';
import { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';
import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import type {
  CustomerBankTransfer,
  CustomerBookingCreationSummary,
  CustomerBookingDetail,
  CustomerPaymentRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import type { Payment } from '@common/interfaces/grpc/payment/v1/payment';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';

import {
  kafka,
  replayPayment,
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

describeBookingPayment('Booking payment emails through BFF HTTP', () => {
  const booking = bookingFixture();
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
  const initialTime = new Date('2030-01-11T03:00:00.000Z');
  let now = initialTime;
  let base: string;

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
    await startBookingConsumer(booking.postgres, () => now, payment.client);

    base = await booking.start({
      now: () => now,
      permissions: (request) =>
        request.get('x-test-actor') === 'booking-staff'
          ? [
              PERMISSION.UI_DASHBOARD_BOOKINGS,
              PERMISSION.BOOKING_GET_ALL,
              PERMISSION.BOOKING_CANCEL,
              PERMISSION.UI_DASHBOARD_PAYMENTS,
              PERMISSION.PAYMENT_READ,
              PERMISSION.PAYMENT_CREATE,
            ]
          : [],
      http: {
        controllers: [
          CustomerBookingsController,
          CustomerBookingPaymentsController,
          PaymentCreateController,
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
  }, 30_000);

  beforeEach(() => {
    now = initialTime;
  });

  afterAll(async () => {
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

  async function createOrder() {
    const departureId = await booking.departure();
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

  it('sends one deposit receipt after Payment confirms the booking', async () => {
    const order = await createOrder();
    const qr = await createQr(order.id, 'deposit');

    now = new Date('2030-01-11T03:05:00.000Z');
    await transfer(
      bank.base,
      secret,
      101,
      qr.transfer.content,
      3_000_000,
      now.toISOString(),
    );
    await waitForKafka(() => subjects(order.code).length >= 2);
    await replayPayment(qr.id);

    expect(subjects(order.code)).toEqual([
      `Booking ${order.code} is on hold`,
      `Deposit received for booking ${order.code}`,
    ]);
    expect([...mailer.emails.values()]).toContainEqual(
      expect.objectContaining({
        to: mailer.accountEmail,
        subject: `Deposit received for booking ${order.code}`,
        text: expect.stringContaining(
          `${mailer.origin}/en/account/bookings/${order.id}`,
        ),
      }),
    );
  }, 20_000);

  it('sends one full-payment receipt when an older QR settles after reissue', async () => {
    now = new Date(Date.now() - 16 * 60_000);
    const order = await createOrder();
    const old = await createQr(order.id, 'full');
    await waitForKafka(() => subjects(order.code).length >= 1);

    now = new Date();
    const expired = await fetch(
      `${base}/account/bookings/${order.id}/payments/${old.id}?locale=en`,
      {
        headers: { 'x-test-actor': 'customer-a' },
      },
    );
    expect(await expired.json()).toMatchObject({
      payment: { status: 'EXPIRED' },
    });
    const reissued = await fetch(`${base}/payments/${old.id}/reissue`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': randomUUID(),
        'x-test-actor': 'booking-staff',
      },
      body: JSON.stringify({ expiresInMinutes: 10 }),
    });
    expect(reissued.status).toBe(201);
    const replacement = (await reissued.json()) as Payment;

    expect(replacement.paymentId).not.toBe(old.id);
    expect(subjects(order.code)).toEqual([`Booking ${order.code} is on hold`]);

    const occurredAt = new Date(
      Date.parse(old.expiresAt) - 60_000,
    ).toISOString();
    await transfer(
      bank.base,
      secret,
      102,
      old.transfer.content,
      10_000_000,
      occurredAt,
    );
    await waitForKafka(() => subjects(order.code).length >= 2);
    await replayPayment(old.id);

    expect(subjects(order.code)).toEqual([
      `Booking ${order.code} is on hold`,
      `Booking ${order.code} is paid in full`,
    ]);
  }, 20_000);

  it('sends one cancellation confirmation with refund guidance when staff approves a paid booking', async () => {
    const order = await createOrder();
    const qr = await createQr(order.id, 'deposit');
    now = new Date('2030-01-11T03:05:00.000Z');
    await transfer(
      bank.base,
      secret,
      103,
      qr.transfer.content,
      3_000_000,
      now.toISOString(),
    );
    await waitForKafka(() => subjects(order.code).length >= 2);

    const submitted = await customerPost(`/${order.id}/cancellation-request`, {
      reason: 'customer_requested',
    });
    expect(submitted.status).toBe(201);
    const detail = async () => {
      const response = await fetch(
        `${base}/account/bookings/${order.id}?locale=en`,
        {
          headers: { 'x-test-actor': 'customer-a' },
        },
      );
      expect(response.status).toBe(200);

      return response.json() as Promise<CustomerBookingDetail>;
    };
    const { customerRequest } = await detail();
    assert(customerRequest);

    const approve = () =>
      fetch(
        `${base}/bookings/${order.id}/cancellation-requests/${customerRequest.id}/resolve?locale=vi`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-test-actor': 'booking-staff',
          },
          body: JSON.stringify({
            decision: 'approved',
            reason: 'Reviewed with the customer',
          }),
        },
      );
    const results = await Promise.all([approve(), approve()]);

    expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
    await replayPayment(qr.id);
    expect(await detail()).toMatchObject({
      status: 'cancelled',
      paidVnd: 3_000_000,
      customerRequest: { status: 'approved' },
    });
    await waitForKafka(() => subjects(order.code).length >= 3);
    const subject = `Booking ${order.code} was cancelled`;

    expect(subjects(order.code)).toEqual([
      `Booking ${order.code} is on hold`,
      `Deposit received for booking ${order.code}`,
      subject,
    ]);
    expect([...mailer.emails.values()]).toContainEqual(
      expect.objectContaining({
        to: mailer.accountEmail,
        subject,
        text: expect.stringContaining(
          'Contact customer support about your refund.',
        ),
      }),
    );
    expect(
      [...mailer.emails.values()].find((email) => email.subject === subject)
        ?.text,
    ).toContain(`${mailer.origin}/en/account/bookings/${order.id}`);
  }, 20_000);
});

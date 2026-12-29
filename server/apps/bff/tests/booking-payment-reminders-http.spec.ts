import { randomUUID } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';

import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import { notificationFixture } from '@bff/test/fixtures/notification.fixture';
import { bookingEmailFixture } from '@bff/test/fixtures/booking-email.fixture';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';
import { PERMISSION } from '@common/constants/enum/role.enum';
import type {
  Booking,
  CustomerBookingCreationSummary,
  CustomerBookingDetail,
} from '@common/interfaces/grpc/booking/v1/booking';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';

describePostgres('Booking payment reminders through BFF HTTP', () => {
  const fixture = bookingFixture();
  const inbox = process.env['NOTIFICATION_TEST_KAFKA_BROKERS']
    ? notificationFixture()
    : undefined;
  const mailer = bookingEmailFixture(true);
  let now = new Date('2030-01-11T03:00:00Z');
  let base: string;
  const owner = { 'x-test-actor': 'customer-a' };

  beforeAll(async () => {
    mailer.start();
    await fixture.initialize();
    await fixture.postgres.query(
      `INSERT INTO tour_locales (tour_id, locale, version, draft_page, published_page, published_at)
       VALUES ($1, 'en', 1, '{}', '{}', now())`,
      [fixture.tourId],
    );

    const notifications = await inbox?.initialize();
    await inbox?.publishFrom(fixture.postgres);
    base = await fixture.start({
      now: () => now,
      permissions: (request) =>
        request.get('x-test-actor')
          ? []
          : [
              PERMISSION.UI_DASHBOARD_BOOKINGS,
              PERMISSION.BOOKING_CREATE,
              PERMISSION.BOOKING_CONFIRM,
              PERMISSION.BOOKING_GET_ALL,
              PERMISSION.BOOKING_CHANGE_DEPARTURE,
            ],
      http: {
        ...notifications,
        controllers: [
          ...(notifications?.controllers ?? []),
          CustomerBookingsController,
        ],
      },
      rpc: { providers: mailer.providers },
    });
    await inbox?.serve(fixture.client);
  }, 20_000);

  afterAll(async () => {
    await inbox?.close();
    await fixture.close();
    mailer.close();
  }, 20_000);

  async function create(departureId: string, price = 7_900_000) {
    const response = await fetch(`${base}/account/bookings?locale=en`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': randomUUID(),
        'x-test-actor': 'customer-a',
      },
      body: JSON.stringify({
        ...fixture.body,
        departureId,
        email: 'booking-contact@example.test',
        phoneNumber: '0901234567',
        adultCount: 1,
        childCount: 0,
        infantCount: 0,
        expectedAdultPriceVnd: price,
      }),
    });

    expect(response.status).toBe(201);

    const { booking } = (await response.json()) as {
      booking: CustomerBookingCreationSummary;
    };

    return booking;
  }

  function post(path: string, body: unknown, headers = {}) {
    return fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  }

  async function createConfirmed(date: string) {
    const departureId = await fixture.departure(4, date);
    const response = await fixture.create({
      ...fixture.body,
      departureId,
      childCount: 0,
      infantCount: 0,
      customerUserId: 'customer-a',
    });

    expect(response.status).toBe(201);

    const booking = (await response.json()) as Booking;

    expect((await post(`/bookings/${booking.id}/confirm`, {})).status).toBe(
      201,
    );

    return booking;
  }

  function attemptsFor(code: string) {
    return mailer.attempts.filter(({ subject }) => subject.includes(code));
  }

  it('delivers the hold reminder once to the account at the ten-minute milestone', async () => {
    now = new Date('2030-01-11T03:00:00Z');
    const { id, code } = await create(fixture.departureId);
    const subject = `Payment reminder for booking ${code}: hold expires soon`;
    const reminders = () =>
      mailer.attempts.filter((email) => email.subject === subject);

    now = new Date('2030-01-11T03:19:59.999Z');
    await waitForKafka(() => mailer.attempts.length >= 2);
    expect(reminders()).toHaveLength(0);

    if (inbox) {
      await inbox.waitForCount(base, 'customer-a', 1);
      const response = await fetch(base + '/notifications/preferences', {
        method: 'PUT',
        headers: { ...owner, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          toast: false,
          sound: false,
          newBookings: false,
          newInquiries: false,
          reminders: false,
        }),
      });
      expect(response.status).toBe(200);
    }

    now = new Date('2030-01-11T03:20:00Z');
    await waitForKafka(() => reminders().length >= 2);

    now = new Date('2030-01-11T03:21:00Z');
    await setTimeout(1200);

    const [first, retry] = reminders();
    expect(first).toEqual(retry);
    expect(
      [...mailer.emails.values()].filter((email) => email.subject === subject),
    ).toEqual([
      expect.objectContaining({
        to: mailer.accountEmail,
        text: expect.stringContaining(`10:30 (Vietnam time).`),
      }),
    ]);
    expect(first.text).toContain(`${mailer.origin}/en/account/bookings/${id}`);

    if (inbox) {
      const history = await inbox.waitForCount(base, 'customer-a', 2);
      expect(history.items[0]).toMatchObject({
        type: 'PAYMENT_HOLD_REMINDER',
        data: { bookingCode: code, deadline: '2030-01-11T03:30:00.000Z' },
      });
      now = new Date('2030-01-11T03:30:00Z');
      await fixture.expire();
      const closed = await inbox.waitForCount(base, 'customer-a', 3);
      expect(closed.items[0]).toMatchObject({
        type: 'BOOKING_HOLD_EXPIRED',
        target: { kind: 'CUSTOMER_BOOKING', id },
      });
    }
  }, 30000);

  it('does not backfill when created after the hold milestone or send for a free booking', async () => {
    now = new Date('2031-03-01T16:54:00Z');
    const shortened = await fixture.departure(4, '2031-03-02');
    const freeDeparture = await fixture.departure(4, '2031-03-02');
    await fixture.postgres.query(
      'UPDATE departures SET price_vnd = 0 WHERE id = $1',
      [freeDeparture],
    );

    const shortHold = await create(shortened);
    const freeBooking = await create(freeDeparture, 0);

    await waitForKafka(() => attemptsFor(freeBooking.code).length === 2);
    await setTimeout(1200);

    expect(attemptsFor(shortHold.code).map(({ subject }) => subject)).toEqual([
      `Booking ${shortHold.code} is on hold`,
      `Booking ${shortHold.code} is on hold`,
    ]);
    expect(attemptsFor(shortHold.code)[0].text).toContain('23:59');
    expect(attemptsFor(freeBooking.code).map(({ subject }) => subject)).toEqual(
      [
        `Booking ${freeBooking.code} is confirmed`,
        `Booking ${freeBooking.code} is confirmed`,
      ],
    );
  }, 12_000);

  it('rechecks the departure before delivery and uses the next applicable milestone', async () => {
    now = new Date('2032-01-05T03:00:00Z');
    const booking = await createConfirmed('2032-01-12');
    const target = await fixture.departure(4, '2032-01-16');
    const reminders = () =>
      attemptsFor(booking.code).filter(({ subject }) =>
        subject.includes('sắp khởi hành'),
      );

    await waitForKafka(() => attemptsFor(booking.code).length === 2);

    now = new Date('2032-01-08T16:59:59.999Z');
    await setTimeout(1200);
    expect(reminders()).toHaveLength(0);

    const lookup = mailer.pauseNextOwnerLookup();

    try {
      now = new Date('2032-01-08T17:00:00Z');
      await lookup.started;

      const requested = await post(
        `/account/bookings/${booking.id}/departure-change-request`,
        {
          departureId: target,
          expectedDepartureDate: '2032-01-16',
          expectedTotalVnd: 15_800_000,
          expectedPriceDifferenceVnd: 0,
        },
        owner,
      );

      expect(requested.status).toBe(201);

      const { customerRequest } =
        (await requested.json()) as CustomerBookingDetail;

      expect(customerRequest).toMatchObject({ status: 'pending' });

      const resolved = await post(
        `/bookings/${booking.id}/departure-change-requests/${customerRequest?.id}/resolve`,
        {
          decision: 'approved',
          reason: 'Confirmed the new departure with the customer',
        },
      );

      expect(resolved.status).toBe(201);
    } finally {
      lookup.resume();
    }

    await setTimeout(1200);
    expect(reminders()).toHaveLength(0);

    now = new Date('2032-01-12T17:00:00Z');
    await waitForKafka(() => reminders().length === 2);

    expect(reminders()[0]).toEqual(
      expect.objectContaining({
        to: mailer.accountEmail,
        text: expect.stringContaining('16/01/2032'),
      }),
    );
    expect(reminders()[0].text).toContain(
      `${mailer.origin}/vi/account/bookings/${booking.id}`,
    );
  }, 15_000);

  it('skips a held reminder when a cancellation request is lodged at the milestone', async () => {
    now = new Date('2033-01-05T03:00:00Z');
    const booking = await createConfirmed('2033-01-12');
    await waitForKafka(() => attemptsFor(booking.code).length === 2);

    const lookup = mailer.pauseNextOwnerLookup();
    let requestId: string | undefined;

    try {
      now = new Date('2033-01-08T17:00:00Z');
      await lookup.started;

      const requested = await post(
        `/account/bookings/${booking.id}/cancellation-request`,
        { reason: 'customer_requested' },
        owner,
      );

      expect(requested.status).toBe(201);

      const { customerRequest } =
        (await requested.json()) as CustomerBookingDetail;
      expect(customerRequest).toMatchObject({ status: 'pending' });
      requestId = customerRequest?.id;
    } finally {
      lookup.resume();
    }

    const reminders = () =>
      attemptsFor(booking.code).filter(({ subject }) =>
        subject.includes('sắp khởi hành'),
      );

    await setTimeout(1200);
    expect(reminders()).toHaveLength(0);

    now = new Date('2033-01-08T17:01:00Z');
    const withdrawn = await post(
      `/account/bookings/${booking.id}/requests/${requestId}/withdraw`,
      {},
      owner,
    );

    expect(withdrawn.status).toBe(201);
    await setTimeout(1200);
    expect(reminders()).toHaveLength(0);
  }, 15_000);

  if (inbox) {
    it('drops a delayed hold reminder when the booking expired before replay', async () => {
      now = new Date('2034-01-11T03:00:00Z');
      const { id } = await create(await fixture.departure(4, '2034-02-16'));
      const received = async (type: string) =>
        (await inbox.list(base, 'customer-a', { type })).items.some(
          (item) => item.target?.id === id,
        );
      await waitForKafka(() => received('BOOKING_HELD'));

      const replay = await inbox.serveDuringOutage(async () => {
        now = new Date('2034-01-11T03:20:00Z');
      });
      now = new Date('2034-01-11T03:30:00Z');
      await fixture.expire();
      await waitForKafka(() => received('BOOKING_HOLD_EXPIRED'));
      await replay();

      expect(await received('PAYMENT_HOLD_REMINDER')).toBe(false);
    }, 60000);
  }
});

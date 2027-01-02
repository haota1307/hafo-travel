import { NOTIFICATION_SERVICE_METHODS } from '@common/interfaces/grpc/notification/v1/notification';
import { randomUUID } from 'node:crypto';

import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import { bookingEmailFixture } from '@bff/test/fixtures/booking-email.fixture';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';
import type { CustomerBookingCreationSummary } from '@common/interfaces/grpc/booking/v1/booking';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';

describePostgres('Customer booking emails through BFF HTTP', () => {
  const fixture = bookingFixture();
  const mailer = bookingEmailFixture(true);
  const { emails, attempts } = mailer;
  const beforeCutoff = new Date('2030-01-11T16:54:00.000Z');
  let now = beforeCutoff;
  let base: string;

  beforeAll(async () => {
    mailer.start();
    await fixture.initialize();
    await fixture.postgres.query(
      `INSERT INTO tour_locales (tour_id, locale, version, draft_page, published_page, published_at)
       VALUES ($1, 'en', 1, '{}', '{}', now()), ($1, 'vi', 1, '{}', '{}', now())`,
      [fixture.tourId],
    );

    base = await fixture.start({
      now: () => now,
      permissions: () => [],
      http: { controllers: [CustomerBookingsController] },
      rpc: { providers: mailer.providers },
    });
  }, 20_000);

  afterAll(async () => {
    await fixture.close();
    mailer.close();
  }, 20_000);

  function create(
    departureId: string,
    price: number,
    key: string,
    locale: string,
  ) {
    return fetch(`${base}/account/bookings?locale=${locale}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': key,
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
  }

  it('has no legacy RPC that can send the same request twice', () => {
    expect(NOTIFICATION_SERVICE_METHODS).not.toHaveProperty('SEND_EMAIL');
  });
  it('sends one localized hold notice to the owner and retains authorization on the linked page', async () => {
    const key = randomUUID();
    const response = await create(fixture.departureId, 7_900_000, key, 'en');

    expect(response.status).toBe(201);
    const { booking } = (await response.json()) as {
      booking: CustomerBookingCreationSummary;
    };

    await waitForKafka(() => attempts.length === 2);
    expect(mailer.commands).toHaveLength(2);
    expect(mailer.commands[0]).toEqual({
      requestId: expect.any(String),
      source: 'booking',
      kind: 'booking',
    });
    expect(attempts[0]).toEqual(attempts[1]);
    expect([...emails.values()]).toEqual([
      expect.objectContaining({
        to: 'account-owner@example.test',
        text: expect.stringContaining('23:59'),
      }),
    ]);
    const [mail] = emails.values();
    const link = new URL(mail.text?.split('\n').at(-1) ?? '');

    expect(link.href).toBe(
      `https://travel.example.test/en/account/bookings/${booking.id}`,
    );
    expect(mail.subject).toContain(booking.code);
    const replay = await create(fixture.departureId, 7_900_000, key, 'en');

    expect(await replay.json()).toMatchObject({ booking: { id: booking.id } });
    expect(
      (
        await fetch(`${base}/account/bookings/${booking.id}?locale=en`, {
          headers: { 'x-test-actor': 'customer-b' },
        })
      ).status,
    ).toBe(404);
    expect(emails.size).toBe(1);

    now = new Date('2030-01-11T16:59:00.000Z');
    const owner = { headers: { 'x-test-actor': 'customer-a' } };
    const detail = `${base}/account/bookings/${booking.id}?locale=en`;
    const expired = await Promise.all([
      fetch(detail, owner),
      fetch(detail, owner),
    ]);

    for (const response of expired) {
      expect(await response.json()).toMatchObject({ status: 'cancelled' });
    }

    await waitForKafka(() => attempts.length >= 4);
    expect(attempts[2]).toEqual(attempts[3]);
    expect([...emails.values()]).toHaveLength(2);
    expect(attempts[2].text).toContain(
      `The hold for booking ${booking.code} expired`,
    );
    expect(attempts[2].text).toContain(
      'If you already made a transfer, contact customer support',
    );
    expect(attempts[2].text).toContain(link.href);
  }, 15_000);

  it('sends one Vietnamese confirmation for a free booking', async () => {
    now = beforeCutoff;
    const departureId = await fixture.departure();
    await fixture.postgres.query(
      'UPDATE departures SET price_vnd = 0 WHERE id = $1',
      [departureId],
    );

    const response = await create(departureId, 0, randomUUID(), 'vi');
    const { booking } = (await response.json()) as {
      booking: CustomerBookingCreationSummary;
    };

    expect(response.status).toBe(201);
    expect(booking.status).toBe('confirmed');
    await waitForKafka(
      () =>
        attempts.filter(({ subject }) => subject.includes(booking.code))
          .length >= 2,
    );

    expect(
      [...emails.values()].filter(({ subject }) =>
        subject.includes(booking.code),
      ),
    ).toEqual([
      expect.objectContaining({
        to: 'account-owner@example.test',
        subject: `Đã xác nhận đơn ${booking.code}`,
        text: expect.stringContaining(
          `https://travel.example.test/vi/account/bookings/${booking.id}`,
        ),
      }),
    ]);
  }, 15_000);
});

import { randomUUID } from 'node:crypto';

import type {
  CustomerBookingCreation,
  CustomerBookingCreationSummary,
  CustomerBookingsList,
} from '@common/interfaces/grpc/booking/v1/booking';

import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';

type CreatedBookingResponse = CustomerBookingCreation & {
  booking: CustomerBookingCreationSummary;
};

describePostgres(
  'customer booking creation over BFF HTTP and Booking gRPC',
  () => {
    const fixture = bookingFixture();
    const normalTime = new Date('2030-01-11T03:00:00.000Z');
    let now = normalTime;
    let base: string;

    beforeAll(async () => {
      await fixture.initialize();
      await fixture.postgres.query(
        `INSERT INTO tour_locales (tour_id, locale, version, draft_page, published_page, published_at)
       VALUES ($1, 'vi', 1, '{}', '{}', now())`,
        [fixture.tourId],
      );

      base = await fixture.start({
        now: () => now,
        permissions: () => ['UI:dashboard/bookings', 'booking.create'],
        http: { controllers: [CustomerBookingsController] },
      });
    }, 20_000);

    beforeEach(() => {
      now = normalTime;
    });

    afterAll(fixture.close, 20_000);

    function create(
      input: Record<string, unknown> = {},
      headers: Record<string, string> = {},
    ) {
      return fetch(`${base}/account/bookings?locale=vi`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': randomUUID(),
          'x-test-actor': 'customer-a',
          ...headers,
        },
        body: JSON.stringify({
          ...fixture.body,
          phoneNumber: '0901234567',
          expectedAdultPriceVnd: 7_900_000,
          expectedChildPriceVnd: 5_900_000,
          expectedInfantPriceVnd: 0,
          ...input,
        }),
      });
    }

    it('holds a ten-person booking for the signed-in account for 30 minutes', async () => {
      const response = await create({
        adultCount: 8,
        customerUserId: 'customer-b',
      });

      expect(response.status).toBe(201);
      const result = (await response.json()) as CreatedBookingResponse;

      expect(result).toEqual({
        outcome: 'created',
        booking: {
          id: expect.any(String),
          code: expect.stringMatching(/^DT-/),
          status: 'pending',
          totalVnd: 69_100_000,
          holdExpiresAt: '2030-01-11T03:30:00.000Z',
        },
      });
      const owner = await fetch(`${base}/account/bookings?locale=vi`, {
        headers: { 'x-test-actor': 'customer-a' },
      });
      const other = await fetch(`${base}/account/bookings?locale=vi`, {
        headers: { 'x-test-actor': 'customer-b' },
      });

      expect(await owner.json()).toMatchObject({
        items: [{ id: result.booking.id, guestCount: 10 }],
      });
      expect(await other.json()).toEqual({ items: [] });
    });

    it('binds the checkout choice to the authenticated create key', async () => {
      const departureId = await fixture.departure();
      const headers = { 'Idempotency-Key': randomUUID() };
      const input = {
        departureId,
        expectedChildPriceVnd: 0,
        paymentChoice: 'full',
      };

      const first = await create(input, headers);
      const replay = await create(input, headers);
      const changed = await create(
        { ...input, paymentChoice: 'deposit' },
        headers,
      );

      expect(first.status).toBe(201);
      expect(await replay.json()).toEqual(await first.json());
      expect(changed.status).toBe(409);
      expect(
        (await create({ ...input, paymentChoice: 'partial' })).status,
      ).toBe(400);
    });

    it('returns current prices before taking seats and keeps the price after creation', async () => {
      const departureId = await fixture.departure();
      const input = { departureId, expectedChildPriceVnd: 100_000 };
      const changed = await create(input);

      expect(changed.status).toBe(200);
      expect(await changed.json()).toEqual({
        outcome: 'price_changed',
        quote: {
          adultPriceVnd: 7_900_000,
          childPriceVnd: 0,
          infantPriceVnd: 0,
          totalVnd: 15_800_000,
          remainingSeats: 10,
        },
      });
      const created = await create({ ...input, expectedChildPriceVnd: 0 });
      expect(created.status).toBe(201);

      await fixture.postgres.query(
        'UPDATE departures SET price_vnd = $1 WHERE id = $2',
        [8_900_000, departureId],
      );
      const reopened = await create(input);

      expect(await reopened.json()).toMatchObject({
        outcome: 'reopened',
        booking: { totalVnd: 15_800_000 },
      });
    });

    it('lets only one account take the last seat', async () => {
      const departureId = await fixture.departure(1);
      const input = {
        departureId,
        adultCount: 1,
        childCount: 0,
        infantCount: 0,
      };
      const responses = await Promise.all([
        create(input),
        create(input, { 'x-test-actor': 'customer-b' }),
      ]);
      const results = await Promise.all(
        responses.map(
          (response) => response.json() as Promise<CustomerBookingCreation>,
        ),
      );

      expect(
        results.filter(({ outcome }) => outcome === 'created'),
      ).toHaveLength(1);
      expect(results).toContainEqual(
        expect.objectContaining({
          outcome: 'capacity_exceeded',
          quote: expect.objectContaining({ remainingSeats: 0 }),
        }),
      );
    });

    it('opens the same pending booking when the owner submits concurrently', async () => {
      const departureId = await fixture.departure(1);
      const input = {
        departureId,
        adultCount: 1,
        childCount: 0,
        infantCount: 0,
      };
      const responses = await Promise.all([create(input), create(input)]);
      const results = await Promise.all(
        responses.map(
          (response) => response.json() as Promise<CreatedBookingResponse>,
        ),
      );

      expect(results.map(({ outcome }) => outcome).sort()).toEqual([
        'created',
        'reopened',
      ]);
      expect(results[0].booking.id).toBe(results[1].booking.id);
    });

    it('recovers a free confirmed booking after a lost response and warns before a second one', async () => {
      const departureId = await fixture.departure();
      await fixture.postgres.query(
        'UPDATE departures SET price_vnd = 0 WHERE id = $1',
        [departureId],
      );
      const input = {
        departureId,
        expectedAdultPriceVnd: 0,
        expectedChildPriceVnd: 0,
      };
      const key = randomUUID();

      await expect(
        create(input, { 'Idempotency-Key': key, 'x-test-drop-response': '1' }),
      ).rejects.toThrow();
      const retried = await create(input, { 'Idempotency-Key': key });
      const saved = (await retried.json()) as CreatedBookingResponse;

      expect(saved).toMatchObject({
        outcome: 'created',
        booking: { status: 'confirmed', totalVnd: 0 },
      });
      const warning = await create(input);
      expect(await warning.json()).toEqual({
        outcome: 'already_confirmed',
        booking: saved.booking,
      });

      const additional = await create({
        ...input,
        allowAdditionalBooking: true,
      });
      const added = (await additional.json()) as CreatedBookingResponse;
      expect(added.booking.id).not.toBe(saved.booking.id);
    });

    it('returns seats from an expired hold and ignores the cancelled booking on the next attempt', async () => {
      const departureId = await fixture.departure(1);
      const input = {
        departureId,
        adultCount: 1,
        childCount: 0,
        infantCount: 0,
      };
      const key = randomUUID();
      const first = await create(input, { 'Idempotency-Key': key });
      const { booking: original } =
        (await first.json()) as CreatedBookingResponse;

      now = new Date('2030-01-11T03:30:00.000Z');
      const retry = await create(input, { 'Idempotency-Key': key });
      expect(await retry.json()).toMatchObject({
        booking: { id: original.id, status: 'cancelled' },
      });

      const next = await create(input);

      expect(next.status).toBe(201);
      const replacement = (await next.json()) as CreatedBookingResponse;
      expect(replacement.booking.id).not.toBe(original.id);
    });

    it('ends online holds at 23:59 Vietnam time and prevents booking on departure day', async () => {
      const departureId = await fixture.departure(1);
      const input = {
        departureId,
        adultCount: 1,
        childCount: 0,
        infantCount: 0,
      };
      now = new Date('2030-01-11T16:50:00.000Z');
      const response = await create(input);
      const result = (await response.json()) as CreatedBookingResponse;

      expect(result.booking.holdExpiresAt).toBe('2030-01-11T16:59:00.000Z');
      now = new Date('2030-01-11T16:59:00.000Z');
      const owner = await fetch(`${base}/account/bookings?locale=vi`, {
        headers: { 'x-test-actor': 'customer-a' },
      });
      const { items } = (await owner.json()) as CustomerBookingsList;
      expect(items).toContainEqual(
        expect.objectContaining({ id: result.booking.id, status: 'cancelled' }),
      );

      now = new Date('2030-01-11T17:00:00.000Z');
      expect((await create(input)).status).toBe(400);
    });

    it('requires session contact details and at least one adult without accepting more than ten guests', async () => {
      expect((await create({}, { 'x-test-unauthenticated': '1' })).status).toBe(
        401,
      );

      for (const fields of [
        { name: ' ' },
        { email: '' },
        { phoneNumber: ' ' },
        { adultCount: 0 },
        { adultCount: 9 },
      ]) {
        expect((await create(fields)).status).toBe(400);
      }
    });
  },
);

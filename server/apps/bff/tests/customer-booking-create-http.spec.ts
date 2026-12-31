import { randomUUID } from 'node:crypto';

import type {
  CustomerBookingCreation,
  CustomerBookingCreationSummary,
  CustomerBookingsList,
} from '@common/interfaces/grpc/booking/v1/booking';

import { CartController } from '@booking/catalog/controllers/cart.controller';
import { CartRepository } from '@booking/catalog/repositories/cart.repository';
import { CartService } from '@booking/catalog/services/cart.service';
import { CartController as CustomerCartController } from '@bff/booking/controllers/cart.controller';
import { CatalogService } from '@booking/catalog/services/catalog.service';
import { CatalogRepository } from '@booking/catalog/repositories/catalog.repository';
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
        http: {
          controllers: [CustomerBookingsController, CustomerCartController],
        },
        rpc: {
          controllers: [CartController],
          providers: [
            CartService,
            CartRepository,
            CatalogService,
            CatalogRepository,
          ],
        },
      });
    }, 20_000);

    beforeEach(() => {
      now = normalTime;
    });

    afterAll(fixture.close, 20_000);

    function cart(
      method = 'GET',
      body?: Record<string, unknown>,
      actor = 'customer-a',
      path = '',
    ) {
      return fetch(base + '/account/cart' + path, {
        method,
        headers: { 'Content-Type': 'application/json', 'x-test-actor': actor },
        body: body ? JSON.stringify(body) : undefined,
      });
    }

    function cartItem(departureId: string, adultCount = 2) {
      return {
        locale: 'vi',
        slug: 'mountain-tour',
        departureId,
        departureDate: '2030-01-12',
        adultCount,
        childCount: 0,
        infantCount: 0,
        priceVnd: 7900000,
        totalVnd: 7900000 * adultCount,
      };
    }

    it('saves one confirmed choice per departure across devices only for the authenticated owner', async () => {
      const a = await fixture.departure(3);
      const b = await fixture.departure(3);
      const read = async (actor = 'customer-a') =>
        (await cart('GET', undefined, actor)).json();

      expect(await read()).toEqual({ items: [] });

      for (const input of [cartItem(a), cartItem(b), cartItem(a, 1)]) {
        expect(await (await cart('PUT', input)).json()).toMatchObject({
          status: 'saved',
        });
      }

      expect(await read()).toMatchObject({
        items: [
          { departureId: a, adultCount: 1, remainingSeats: 3 },
          { departureId: b, adultCount: 2 },
        ],
      });
      expect(await read('customer-b')).toEqual({ items: [] });
      expect(
        (await cart('DELETE', undefined, 'customer-b', '/' + a)).status,
      ).toBe(404);
      expect(
        (
          await cart(
            'PUT',
            { ...cartItem(a), customerUserId: 'customer-a' },
            'customer-b',
          )
        ).status,
      ).toBe(400);
      expect(await read('customer-b')).toEqual({ items: [] });
      expect(
        await (
          await cart('PUT', { ...cartItem(a), priceVnd: 0, totalVnd: 0 })
        ).json(),
      ).toMatchObject({ status: 'changed', quote: { totalVnd: 15800000 } });
      expect(await (await cart('PUT', cartItem(b, 4))).json()).toMatchObject({
        status: 'unavailable',
        quote: { issue: 'notEnoughSeats' },
      });
      expect(await read()).toMatchObject({
        items: [
          { departureId: a, adultCount: 1 },
          { departureId: b, adultCount: 2 },
        ],
      });

      for (const id of [a, b]) {
        expect(
          (await cart('DELETE', undefined, 'customer-a', '/' + id)).status,
        ).toBe(200);
      }

      expect(await read()).toEqual({ items: [] });
    });

    it('merges missing departures once and keeps account counts without accepting new prices or missing seats', async () => {
      const actor = 'merge';
      const a = cartItem(await fixture.departure());
      const b = cartItem(await fixture.departure());
      const c = cartItem(await fixture.departure());
      const changed = cartItem(await fixture.departure());
      const full = cartItem(await fixture.departure(1));
      const merge = async (items: Record<string, unknown>[]) => {
        const response = await cart('PUT', { items }, actor, '/merge');

        expect(response.status).toBe(200);

        return response.json();
      };

      expect(await merge([])).toEqual({ results: [] });

      for (const item of [b, c]) {
        expect((await cart('PUT', item, actor)).status).toBe(200);
      }

      const items = [
        a,
        cartItem(b.departureId, 1),
        { ...changed, totalVnd: 500000 },
        full,
      ];

      for (const status of ['saved', 'duplicate']) {
        expect(await merge(items)).toMatchObject({
          results: [
            { status },
            { status: 'duplicate', quote: { adultCount: 2 } },
            { status: 'changed' },
            { status: 'unavailable' },
          ],
        });
        expect(
          await (await cart('GET', undefined, actor)).json(),
        ).toMatchObject({
          items: [
            { departureId: b.departureId, adultCount: 2 },
            { departureId: c.departureId },
            { departureId: a.departureId },
          ],
        });
      }
    });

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

    it('removes only exact account and guest counts on new pending and free orders, preserving failed, replayed and reopened choices', async () => {
      const actor = 'checkout-owner';
      const other = 'checkout-other';
      const read = async (user = actor) =>
        (await cart('GET', undefined, user)).json();
      const save = async (input: Record<string, unknown>, user = actor) => {
        expect(await (await cart('PUT', input, user)).json()).toMatchObject({
          status: 'saved',
        });
      };
      const pending = cartItem(await fixture.departure());
      const revised = {
        ...cartItem(await fixture.departure(), 1),
        childCount: 1,
        childPriceVnd: 0,
      };
      const free = {
        ...cartItem(await fixture.departure()),
        priceVnd: 0,
        totalVnd: 0,
      };
      await fixture.postgres.query(
        'UPDATE departures SET price_vnd=0 WHERE id=$1',
        [free.departureId],
      );
      const book = async (item: typeof pending, key = randomUUID()) => {
        const response = await create(
          {
            departureId: item.departureId,
            adultCount: 2,
            childCount: 0,
            infantCount: 0,
            expectedAdultPriceVnd: item.priceVnd,
          },
          { 'x-test-actor': actor, 'Idempotency-Key': key },
        );

        return response.json();
      };

      await save(pending);
      await save(revised);
      await save(free);
      await save(pending, other);

      expect(await book({ ...pending, priceVnd: 0 })).toMatchObject({
        outcome: 'price_changed',
      });
      expect(await read()).toMatchObject({
        items: [
          { departureId: pending.departureId },
          { departureId: revised.departureId },
          { departureId: free.departureId },
        ],
      });

      const key = randomUUID();
      expect(await book(pending, key)).toMatchObject({
        outcome: 'created',
        booking: { status: 'pending' },
      });
      expect(await read()).toMatchObject({
        items: [
          { departureId: revised.departureId },
          { departureId: free.departureId },
        ],
      });
      expect(await read(other)).toMatchObject({
        items: [{ departureId: pending.departureId }],
      });

      expect(await book(revised)).toMatchObject({ outcome: 'created' });
      expect(await read()).toMatchObject({
        items: [
          { adultCount: 1, childCount: 1 },
          { departureId: free.departureId },
        ],
      });
      expect(await book(free)).toMatchObject({
        outcome: 'created',
        booking: { status: 'confirmed' },
      });
      expect(await read()).toMatchObject({
        items: [{ departureId: revised.departureId }],
      });

      await save(pending);
      await save(free);
      expect(await book(pending, key)).toMatchObject({ outcome: 'created' });
      expect(await book(pending)).toMatchObject({ outcome: 'reopened' });
      expect(await book(free)).toMatchObject({ outcome: 'already_confirmed' });
      expect(await read()).toMatchObject({
        items: [
          { departureId: revised.departureId },
          { departureId: pending.departureId },
          { departureId: free.departureId },
        ],
      });
    });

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

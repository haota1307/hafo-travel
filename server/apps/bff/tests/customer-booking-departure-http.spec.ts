import assert from 'node:assert/strict';

import type {
  Booking,
  CustomerBookingDetail,
} from '@common/interfaces/grpc/booking/v1/booking';

import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';

describePostgres('customer departure changes over BFF HTTP', () => {
  const fixture = bookingFixture();
  const owner = { 'x-test-actor': 'customer-owner' };
  let base: string;
  let now: Date;

  beforeAll(async () => {
    await fixture.initialize();
    base = await fixture.start({
      now: () => now,
      runExpiryWorker: true,
      http: { controllers: [CustomerBookingsController] },
      permissions: (request) =>
        request.get('x-test-actor')
          ? []
          : [
              'UI:dashboard/bookings',
              'booking.get_all',
              'booking.create',
              'booking.confirm',
              ...(request.get('x-test-read-only')
                ? []
                : ['booking.change_departure']),
            ],
    });
  }, 20_000);

  beforeEach(() => {
    now = new Date('2029-12-01T03:00:00.000Z');
  });

  afterAll(fixture.close, 20_000);

  function post(path: string, body: unknown, headers = {}) {
    return fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  }

  async function source(date = '2030-01-12', confirm = true) {
    const departureId = await fixture.departure(2, date);
    const response = await fixture.create({
      ...fixture.body,
      departureId,
      customerUserId: owner['x-test-actor'],
      childCount: 0,
      infantCount: 0,
    });
    expect(response.status).toBe(201);
    const booking = (await response.json()) as Booking;

    if (confirm) {
      expect(
        (await post('/bookings/' + booking.id + '/confirm', {})).status,
      ).toBe(201);
    }

    return booking;
  }

  async function detail(id: string) {
    const response = await fetch(base + '/account/bookings/' + id, {
      headers: owner,
    });
    expect(response.status).toBe(200);

    return response.json() as Promise<CustomerBookingDetail>;
  }

  function requestChange(
    id: string,
    departureId: string,
    expectedTotalVnd = 16300000,
    headers = owner,
    expectedDepartureDate = '2030-01-13',
  ) {
    return post(
      '/account/bookings/' + id + '/departure-change-request',
      {
        departureId,
        expectedDepartureDate,
        expectedTotalVnd,
        expectedPriceDifferenceVnd: expectedTotalVnd - 15800000,
      },
      headers,
    );
  }

  function resolve(
    id: string,
    requestId: string,
    decision = 'approved',
    headers = {},
  ) {
    return post(
      '/bookings/' +
        id +
        '/departure-change-requests/' +
        requestId +
        '/resolve',
      { decision, reason: 'Reviewed with the customer' },
      headers,
    );
  }

  async function setPrice(id: string, priceVnd: number) {
    await fixture.postgres.query(
      'UPDATE departures SET price_vnd = $2 WHERE id = $1',
      [id, priceVnd],
    );
  }

  it('quotes the same tour and moves seats only after approval at the agreed price', async () => {
    const booking = await source();
    const target = await fixture.departure(2, '2030-01-13');
    await setPrice(target, 8150000);
    const full = await fixture.departure(1, '2030-01-14');
    const options = await fetch(
      base + '/account/bookings/' + booking.id + '/departure-change-options',
      { headers: owner },
    );

    expect(options.status).toBe(200);
    const { items } = (await options.json()) as {
      items: { departureId: string }[];
    };
    expect(items).toContainEqual(
      expect.objectContaining({
        departureId: target,
        departureDate: '2030-01-13',
        totalVnd: 16300000,
        priceDifferenceVnd: 500000,
      }),
    );
    expect(items.map(({ departureId }) => departureId)).not.toContain(full);
    expect(items.map(({ departureId }) => departureId)).not.toContain(
      booking.departureId,
    );
    expect((await requestChange(booking.id, full)).status).toBe(409);
    expect(
      (
        await requestChange(booking.id, target, 16300000, {
          'x-test-actor': 'other-account',
        })
      ).status,
    ).toBe(404);
    expect((await requestChange(booking.id, target)).status).toBe(201);
    const pending = await detail(booking.id);
    expect(pending).toMatchObject({
      departureDate: '2030-01-12',
      canEditDetails: false,
      customerRequest: {
        type: 'departure_change',
        status: 'pending',
        proposedDepartureId: target,
        proposedTotalVnd: 16300000,
        priceDifferenceVnd: 500000,
      },
    });
    assert(pending.customerRequest);
    const requestId = pending.customerRequest.id;

    expect(
      (
        await resolve(booking.id, requestId, 'approved', {
          'x-test-read-only': '1',
        })
      ).status,
    ).toBe(403);
    await setPrice(target, 8300000);
    const mismatchedPrice = await resolve(booking.id, requestId);

    expect(mismatchedPrice.status).toBe(409);
    expect(await mismatchedPrice.json()).toMatchObject({
      message: 'BOOKING_DEPARTURE_PRICE_CHANGED',
    });
    expect(await detail(booking.id)).toMatchObject({
      departureDate: '2030-01-12',
      customerRequest: { status: 'pending' },
    });

    await setPrice(target, 8150000);
    expect((await resolve(booking.id, requestId)).status).toBe(201);
    expect(await detail(booking.id)).toMatchObject({
      code: booking.code,
      departureDate: '2030-01-13',
      totalVnd: 16300000,
      customerRequest: { status: 'approved' },
      history: expect.arrayContaining([
        { action: 'departure_changed', createdAt: now.toISOString() },
      ]),
    });
    const createAt = (departureId: string) =>
      fixture.create({
        ...fixture.body,
        departureId,
        childCount: 0,
        infantCount: 0,
      });

    expect((await createAt(booking.departureId)).status).toBe(201);
    expect((await createAt(target)).status).toBe(409);
  });

  it('lets a different booking take the proposed seats and preserves the original trip on rejection', async () => {
    const booking = await source();
    const target = await fixture.departure(2, '2030-01-13');
    const unpaid = await source('2030-01-14', false);

    expect((await requestChange(unpaid.id, target, 15800000)).status).toBe(409);
    expect((await requestChange(booking.id, target, 15800000)).status).toBe(
      201,
    );
    expect((await requestChange(booking.id, target, 15800000)).status).toBe(
      409,
    );
    expect(
      (
        await post(
          '/account/bookings/' + booking.id + '/cancellation-request',
          {
            reason: 'customer_requested',
          },
          owner,
        )
      ).status,
    ).toBe(409);

    const { customerRequest } = await detail(booking.id);
    assert(customerRequest);

    const competitor = await fixture.create({
      ...fixture.body,
      departureId: target,
      childCount: 0,
      infantCount: 0,
    });
    expect(competitor.status).toBe(201);
    expect((await resolve(booking.id, customerRequest.id)).status).toBe(409);
    expect(
      (await resolve(booking.id, customerRequest.id, 'rejected')).status,
    ).toBe(201);
    expect(await detail(booking.id)).toMatchObject({
      departureDate: '2030-01-12',
      canEditDetails: true,
      customerRequest: {
        status: 'rejected',
        resolutionReason: 'Reviewed with the customer',
      },
    });
  });

  it('serializes withdrawal and approval on the same departure change', async () => {
    const booking = await source();
    const target = await fixture.departure(2, '2030-01-13');

    expect((await requestChange(booking.id, target, 15800000)).status).toBe(
      201,
    );
    const { customerRequest } = await detail(booking.id);
    assert(customerRequest);

    const [withdrawal, approval] = await Promise.all([
      post(
        '/account/bookings/' +
          booking.id +
          '/requests/' +
          customerRequest.id +
          '/withdraw',
        {},
        owner,
      ),
      resolve(booking.id, customerRequest.id),
    ]);
    expect([withdrawal.status, approval.status].sort()).toEqual([201, 409]);
    const approved = approval.status === 201;
    const saved = await detail(booking.id);

    expect(saved).toMatchObject({
      departureDate: approved ? '2030-01-13' : '2030-01-12',
      customerRequest: { status: approved ? 'approved' : 'withdrawn' },
    });
    expect(
      saved.history.filter(({ action }) => action === 'departure_changed'),
    ).toHaveLength(approved ? 1 : 0);
  });

  it.each([
    ['2030-01-15', '2030-01-20'],
    ['2030-01-20', '2030-01-15'],
  ])(
    'expires a change from %s to %s on the earlier date in Vietnam',
    async (from, to) => {
      const booking = await source(from);
      const target = await fixture.departure(2, to);
      now = new Date('2030-01-14T16:59:59.999Z');

      expect(
        (await requestChange(booking.id, target, 15800000, owner, to)).status,
      ).toBe(201);
      const { customerRequest } = await detail(booking.id);
      assert(customerRequest);
      expect(customerRequest.expiresOn).toBe('2030-01-15');

      now = new Date('2030-01-14T17:00:00.000Z');
      const [approval, expired] = await Promise.all([
        resolve(booking.id, customerRequest.id),
        detail(booking.id),
      ]);

      expect(approval.status).toBe(409);
      expect(expired).toMatchObject({
        departureDate: from,
        customerRequest: { status: 'expired' },
      });
      expect(
        expired.history.filter(({ action }) => action === 'departure_changed'),
      ).toHaveLength(0);
    },
  );
});

import type {
  Booking,
  BookingHistoryList,
  BookingListResponse,
} from '@common/interfaces/grpc/booking/v1/booking';

import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';

describePostgres('booking history over BFF HTTP and Booking gRPC', () => {
  const fixture = bookingFixture();
  const { body, create } = fixture;
  let base: string;
  let now = new Date('2029-12-01T03:00:00.000Z');

  beforeAll(async () => {
    await fixture.initialize();

    base = await fixture.start({
      now: () => now,
      permissions: (request) => [
        ...(request.get('x-test-no-ui') ? [] : ['UI:dashboard/bookings']),
        ...(request.get('x-test-no-read') ? [] : ['booking.get_all']),
        ...(request.get('x-test-read-only') ? [] : ['booking.create']),
        ...(request.get('x-test-no-confirm') ? [] : ['booking.confirm']),
        ...(request.get('x-test-no-update') ? [] : ['booking.update']),
        ...(request.get('x-test-no-adjust') ? [] : ['booking.adjust_price']),
        'booking.cancel',
      ],
      runExpiryWorker: true,
    });
  }, 20_000);

  afterAll(fixture.close, 20_000);

  async function read<TResult = BookingListResponse>(path = '') {
    const response = await fetch(`${base}/bookings${path}`);

    expect(response.status).toBe(200);

    return response.json() as Promise<TResult>;
  }

  it('keeps creation and every recorded staff change readable after cancellation in both locales', async () => {
    const response = await create();
    expect(response.status).toBe(201);
    const saved = (await response.json()) as Booking;
    const operations: [string, string, Record<string, unknown>][] = [
      [
        'POST',
        'contact',
        { name: 'New contact', email: 'new@example.com', note: 'Call later' },
      ],
      [
        'PATCH',
        'passengers',
        { passengers: [{ name: 'Passenger one', ageGroup: 'adult' }] },
      ],
      ['POST', 'extend-hold', { holdExpiresAt: '2029-12-03T03:00:00.000Z' }],
      [
        'POST',
        'adjust-price',
        {
          discountVnd: 500000,
          discountReason: 'Group discount',
          surchargeVnd: 300000,
          surchargeReason: 'Transfer',
        },
      ],
      ['PATCH', 'counts', { adultCount: 3, childCount: 1, infantCount: 1 }],
      ['POST', 'confirm', { note: 'Agreed by phone' }],
      [
        'PATCH',
        'counts',
        {
          adultCount: 2,
          childCount: 1,
          infantCount: 1,
          reason: 'One guest withdrew',
        },
      ],
      [
        'POST',
        'cancel',
        { reason: 'customer_requested', note: 'Customer called' },
      ],
    ];

    for (const [method, action, input] of operations) {
      now = new Date(now.getTime() + 1000);
      const changed = await fetch(
        `${base}/bookings/${saved.id}/${action}?locale=vi`,
        {
          method,
          headers: {
            'Content-Type': 'application/json',
            'x-test-actor': 'operator-42',
          },
          body: JSON.stringify(input),
        },
      );

      expect(changed.status).toBe(method === 'POST' ? 201 : 200);
    }

    for (const locale of ['vi', 'en']) {
      const { items } = await read<BookingHistoryList>(
        `/${saved.id}/history?locale=${locale}`,
      );

      expect(items.map((item) => item.action)).toEqual([
        'created',
        'contact_updated',
        'passengers_updated',
        'hold_extended',
        'price_adjusted',
        'counts_updated',
        'confirmed',
        'counts_updated',
        'cancelled',
      ]);
      expect(items[0]).toMatchObject({
        actorUserId: 'booking-staff',
        createdAt: '2029-12-01T03:00:00.000Z',
      });
      expect(JSON.parse(items[0].afterJson)).toMatchObject({
        code: saved.code,
        name: body.name,
      });
      expect(JSON.parse(items[1].beforeJson ?? '{}')).toMatchObject({
        name: body.name,
      });
      expect(JSON.parse(items[1].afterJson)).toMatchObject({
        name: 'New contact',
        note: 'Call later',
      });
      expect(JSON.parse(items[7].afterJson)).toMatchObject({
        reason: 'One guest withdrew',
        adultCount: 2,
      });
      expect(items[8]).toMatchObject({
        actorUserId: 'operator-42',
        createdAt: '2029-12-01T03:00:08.000Z',
      });
      expect(JSON.parse(items[8].beforeJson ?? '{}')).toMatchObject({
        status: 'confirmed',
      });
      expect(JSON.parse(items[8].afterJson)).toMatchObject({
        status: 'cancelled',
        cancellationReason: 'customer_requested',
        cancellationNote: 'Customer called',
      });
    }

    for (const denied of ['x-test-no-read', 'x-test-no-ui']) {
      const deniedResponse = await fetch(
        `${base}/bookings/${saved.id}/history`,
        { headers: { [denied]: '1' } },
      );

      expect(deniedResponse.status).toBe(403);
      expect(await deniedResponse.text()).not.toContain('New contact');
    }

    for (const method of ['POST', 'PATCH', 'DELETE']) {
      expect(
        (await fetch(`${base}/bookings/${saved.id}/history`, { method }))
          .status,
      ).toBe(404);
    }

    expect(
      (await read<BookingHistoryList>(`/${saved.id}/history`)).items,
    ).toHaveLength(9);
  });

  it('records automatic expiration as a system action with a cancellation reason', async () => {
    const response = await create();
    expect(response.status).toBe(201);
    const saved = (await response.json()) as Booking;
    now = new Date(saved.holdExpiresAt);
    const { items } = await read<BookingHistoryList>(`/${saved.id}/history`);

    expect(items).toHaveLength(2);
    expect(items[1]).toMatchObject({
      action: 'expired',
      actorUserId: 'system',
      createdAt: now.toISOString(),
    });
    expect(JSON.parse(items[1].beforeJson ?? '{}')).toMatchObject({
      status: 'pending',
    });
    expect(JSON.parse(items[1].afterJson)).toMatchObject({
      status: 'cancelled',
      cancellationReason: 'hold_expired',
    });
  });
});

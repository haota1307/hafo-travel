import { randomUUID } from 'node:crypto';

import type {
  Booking,
  BookingDepartureList,
  BookingHistoryList,
  BookingListResponse,
} from '@common/interfaces/grpc/booking/v1/booking';

import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';

describePostgres('price adjustments over BFF HTTP and Booking gRPC', () => {
  const fixture = bookingFixture();
  const { postgres, departureId, body, create, departure } = fixture;
  let base: string;
  let now = new Date('2029-12-01T03:00:00.000Z');

  beforeAll(async () => {
    await fixture.initialize();

    base = await fixture.start({
      now: () => now,
      permissions: (request) => [
        'UI:dashboard/payments',
        'payment.read',
        ...(request.get('x-test-no-ui') ? [] : ['UI:dashboard/bookings']),
        ...(request.get('x-test-no-read') ? [] : ['booking.get_all']),
        ...(request.get('x-test-read-only') ? [] : ['booking.create']),
        ...(request.get('x-test-no-confirm') ? [] : ['booking.confirm']),
        ...(request.get('x-test-no-update') ? [] : ['booking.update']),
        ...(request.get('x-test-no-adjust') ? [] : ['booking.adjust_price']),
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

  it('confirms a fully discounted booking once and keeps its seats after the usual hold period', async () => {
    const trip = await departure(5);
    const input = {
      ...body,
      departureId: trip,
      discountVnd: 15_800_000,
      discountReason: 'Complimentary trip',
    };
    const headers = {
      'Idempotency-Key': randomUUID(),
      'x-test-no-confirm': '1',
    };
    const response = await create(input, headers);

    expect(response.status).toBe(201);

    const saved = (await response.json()) as Booking;

    expect(saved).toMatchObject({
      status: 'confirmed',
      confirmedAt: saved.createdAt,
      holdExpiresAt: saved.createdAt,
      totalVnd: 0,
      paymentStatus: 'not_required',
      paidVnd: 0,
      remainingVnd: 0,
    });
    expect(await (await create(input, headers)).json()).toEqual(saved);
    expect((await create(input)).status).toBe(409);

    const priorTime = now;
    now = new Date('2029-12-03T03:00:00.000Z');

    try {
      expect(await read<Booking>(`/${saved.id}`)).toEqual(saved);
      expect(await read(`?departureId=${trip}`)).toMatchObject({
        items: [saved],
        total: 1,
      });

      const options = await read<BookingDepartureList>('/departures');

      expect(options.items.find(({ id }) => id === trip)).toMatchObject({
        heldSeats: 0,
        confirmedSeats: 4,
        remainingSeats: 1,
      });
    } finally {
      now = priorTime;
    }
  });

  it('persists adjustments and fare snapshots and records later changes over HTTP', async () => {
    const input = {
      ...body,
      discountVnd: 500000,
      surchargeVnd: 300000,
      discountReason: 'Loyal customer',
      surchargeReason: 'Extra service',
    };
    const response = await create(input);
    expect(response.status).toBe(201);
    const saved = (await response.json()) as Booking;
    expect(saved.totalVnd).toBe(21500000);
    await postgres.query(
      'UPDATE departures SET price_vnd = 9900000 WHERE id = $1',
      [departureId],
    );
    expect(await read<Booking>(`/${saved.id}?locale=en`)).toMatchObject({
      totalVnd: 21500000,
      adultPriceVnd: 7900000,
      childPriceVnd: 5900000,
    });

    const updatedResponse = await fetch(
      `${base}/bookings/${saved.id}/adjust-price?locale=en`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          discountVnd: 600000,
          surchargeVnd: 300000,
          discountReason: 'Revised discount',
          surchargeReason: 'Extra service',
        }),
      },
    );
    expect(updatedResponse.status).toBe(201);
    const updated = await read<Booking>(`/${saved.id}?locale=vi`);
    expect(updated).toMatchObject({
      totalVnd: 21400000,
      adultPriceVnd: 7900000,
      childPriceVnd: 5900000,
      discountVnd: 600000,
      surchargeVnd: 300000,
      discountReason: 'Revised discount',
      surchargeReason: 'Extra service',
    });
    const history = await read<BookingHistoryList>(
      `/${saved.id}/history?locale=en`,
    );
    const change = history.items.find(
      (item) => item.action === 'price_adjusted',
    );
    expect(change?.actorUserId).toBe('booking-staff');
    expect(JSON.parse(change?.beforeJson ?? '{}')).toMatchObject({
      totalVnd: 21500000,
      discountVnd: 500000,
    });
    expect(JSON.parse(change?.afterJson ?? '{}')).toMatchObject({
      totalVnd: 21400000,
      discountReason: 'Revised discount',
    });
  });
  it('rejects forbidden, invalid and negative adjustments without changing the booking or history', async () => {
    const trip = await departure();
    const saved = (await (
      await create({ ...body, departureId: trip })
    ).json()) as Booking;
    const input = {
      discountVnd: 100000,
      surchargeVnd: 0,
      discountReason: 'Discount',
      surchargeReason: '',
    };

    expect(
      (
        await create(
          { ...body, departureId: trip, ...input },
          { 'x-test-no-adjust': '1' },
        )
      ).status,
    ).toBe(403);

    for (const [adjustment, headers, expected] of [
      [input, { 'x-test-no-adjust': '1' }, 403],
      [{ ...input, discountReason: '   ' }, {}, 400],
      [{ ...input, discountVnd: 999999999 }, {}, 400],
      [{ ...input, discountVnd: -1 }, {}, 400],
      [{ ...input, surchargeVnd: 1.5, surchargeReason: 'Extra' }, {}, 400],
    ] as const) {
      const response = await fetch(
        `${base}/bookings/${saved.id}/adjust-price?locale=vi`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify(adjustment),
        },
      );
      expect(response.status).toBe(expected);
      const current = await read<Booking>(`/${saved.id}?locale=vi`);
      expect(current).toEqual(saved);
      expect(
        (await read<BookingHistoryList>(`/${saved.id}/history?locale=vi`))
          .items,
      ).toHaveLength(1);
    }
  });

  it('blocks adjustments on cancelled bookings and after the Vietnam departure day', async () => {
    const trip = await departure();
    const pending = (await (
      await create({ ...body, departureId: trip })
    ).json()) as Booking;
    const confirmed = (await (
      await create({ ...body, departureId: await departure() })
    ).json()) as Booking;
    expect(
      (
        await fetch(`${base}/bookings/${confirmed.id}/confirm?locale=vi`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        })
      ).status,
    ).toBe(201);
    now = new Date('2030-01-12T17:00:00Z');

    try {
      for (const saved of [pending, confirmed]) {
        const before = await read<Booking>(`/${saved.id}?locale=vi`);
        const history = await read<BookingHistoryList>(
          `/${saved.id}/history?locale=vi`,
        );
        const response = await fetch(
          `${base}/bookings/${saved.id}/adjust-price?locale=en`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              discountVnd: 100000,
              discountReason: 'Discount',
            }),
          },
        );
        expect(response.status).toBe(409);
        expect(await read<Booking>(`/${saved.id}?locale=en`)).toMatchObject({
          totalVnd: before.totalVnd,
          status: before.status,
        });
        expect(
          (await read<BookingHistoryList>(`/${saved.id}/history?locale=vi`))
            .items,
        ).toEqual(history.items);
      }
    } finally {
      now = new Date('2029-12-01T03:00:00.000Z');
    }
  });
});

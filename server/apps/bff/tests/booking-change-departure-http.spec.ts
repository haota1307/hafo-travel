import { randomUUID } from 'node:crypto';

import type {
  Booking,
  BookingHistoryList,
  BookingListResponse,
} from '@common/interfaces/grpc/booking/v1/booking';

import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';

describePostgres('departure changes over BFF HTTP and Booking gRPC', () => {
  const fixture = bookingFixture();
  const { postgres, tourId, body, create, departure } = fixture;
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
        ...(request.get('x-test-no-change')
          ? []
          : ['booking.change_departure']),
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

  it('moves the whole booking using new fares, preserving adjustments, code and history', async () => {
    const source = await departure();
    const target = await departure(10, '2030-01-13', 5900000, 0);
    const saved = (await (
      await create({
        ...body,
        departureId: source,
        discountVnd: 500000,
        discountReason: 'Discount',
        surchargeVnd: 300000,
        surchargeReason: 'Service',
      })
    ).json()) as Booking;
    const response = await fetch(
      `${base}/bookings/${saved.id}/change-departure?locale=en`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-test-read-only': '1',
        },
        body: JSON.stringify({ departureId: target }),
      },
    );
    expect(response.status).toBe(201);
    expect(await read<Booking>(`/${saved.id}?locale=en`)).toMatchObject({
      code: saved.code,
      departureId: target,
      totalVnd: 21500000,
      discountVnd: 500000,
      surchargeVnd: 300000,
    });
    const history = await read<BookingHistoryList>(
      `/${saved.id}/history?locale=en`,
    );
    expect(
      history.items.find((item) => item.action === 'departure_changed'),
    ).toMatchObject({ actorUserId: 'booking-staff' });
  });

  function change(
    id: string,
    target: string,
    reason?: string,
    headers: Record<string, string> = {},
  ) {
    return fetch(`${base}/bookings/${id}/change-departure?locale=en`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ departureId: target, reason }),
    });
  }

  async function simple(
    source: string | undefined = undefined,
    extra: Record<string, unknown> = {},
  ) {
    return (await (
      await create({
        ...body,
        departureId: source ?? (await departure()),
        adultCount: 2,
        childCount: 0,
        infantCount: 0,
        ...extra,
      })
    ).json()) as Booking;
  }

  it('requires independent change permission for choices and writes and records confirmed value changes', async () => {
    const saved = await simple();
    const target = await departure();
    await postgres.query(
      'UPDATE departures SET price_vnd = 9000000 WHERE id = $1',
      [target],
    );
    await fetch(`${base}/bookings/${saved.id}/confirm?locale=vi`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    expect(
      (await change(saved.id, target, undefined, { 'x-test-no-change': '1' }))
        .status,
    ).toBe(403);
    expect(
      (
        await fetch(
          `${base}/bookings/${saved.id}/change-departure-options?locale=en`,
          { headers: { 'x-test-no-change': '1' } },
        )
      ).status,
    ).toBe(403);
    const options = await fetch(
      `${base}/bookings/${saved.id}/change-departure-options?locale=en`,
      { headers: { 'x-test-read-only': '1', 'x-test-no-confirm': '1' } },
    );
    expect(options.status).toBe(200);
    expect((await change(saved.id, target)).status).toBe(400);
    expect((await change(saved.id, target, '   ')).status).toBe(400);
    await postgres.query(
      "UPDATE departures SET status = 'closed' WHERE id = $1",
      [saved.departureId],
    );
    expect(
      (
        await change(saved.id, target, 'Customer chose a later trip', {
          'x-test-read-only': '1',
          'x-test-no-confirm': '1',
        })
      ).status,
    ).toBe(201);
    expect(await read<Booking>(`/${saved.id}?locale=vi`)).toMatchObject({
      code: saved.code,
      departureId: target,
      status: 'confirmed',
      totalVnd: 18000000,
    });
    const history = await read<BookingHistoryList>(
      `/${saved.id}/history?locale=en`,
    );
    const event = history.items.find(
      (item) => item.action === 'departure_changed',
    );
    expect(JSON.parse(event?.beforeJson ?? '{}')).toMatchObject({
      departureId: saved.departureId,
    });
    expect(JSON.parse(event?.afterJson ?? '{}')).toMatchObject({
      departureId: target,
      reason: 'Customer chose a later trip',
    });
  });

  it('offers another tour and moves the booking with the new fares and age rules', async () => {
    const saved = await simple(undefined, { childCount: 1 });
    const target = await departure(10, '2030-01-13', 5900000);
    const otherTour = randomUUID();
    await postgres.query(
      'INSERT INTO tours (id, slug, child_min_age, adult_min_age) VALUES ($1, $2, 3, 14)',
      [otherTour, 'other-tour'],
    );
    await postgres.query('UPDATE departures SET tour_id = $2 WHERE id = $1', [
      target,
      otherTour,
    ]);

    const options = await read<{ items: { id: string }[] }>(
      `/${saved.id}/change-departure-options?locale=en`,
    );
    expect(options.items).toContainEqual(
      expect.objectContaining({ id: target, tourId: otherTour }),
    );
    expect(options.items.some((item) => item.id === saved.departureId)).toBe(
      false,
    );
    const incompatible = await simple(undefined, {
      passengers: [
        { name: 'An', ageGroup: 'adult', dateOfBirth: '2017-01-01' },
      ],
    });

    expect((await change(incompatible.id, target)).status).toBe(400);
    expect(await read<Booking>(`/${incompatible.id}?locale=en`)).toEqual(
      incompatible,
    );

    const response = await change(saved.id, target);

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      id: saved.id,
      code: saved.code,
      tourId: otherTour,
      departureId: target,
      totalVnd: 21700000,
      guestAgeRules: { childMinAge: 3, adultMinAge: 14 },
    });
    const history = await read<BookingHistoryList>(
      `/${saved.id}/history?locale=en`,
    );
    const event = history.items.find(
      (item) => item.action === 'departure_changed',
    );

    expect(JSON.parse(event?.beforeJson ?? '{}')).toMatchObject({
      tourId,
      departureId: saved.departureId,
    });
    expect(JSON.parse(event?.afterJson ?? '{}')).toMatchObject({
      tourId: otherTour,
      departureId: target,
    });
  });

  it('leaves booking, history and source occupancy intact when target is closed, full, missing fares, invalid or negative', async () => {
    const source = await departure();
    const saved = await simple(source, {
      childCount: 1,
      discountVnd: 1000000,
      discountReason: 'Discount',
    });
    const closed = await departure(10, '2030-01-13', 0, 0, 'closed');
    const full = await departure(2);
    const missing = await departure(10, '2030-01-13', null);
    const free = await departure();
    await postgres.query('UPDATE departures SET price_vnd = 0 WHERE id = $1', [
      free,
    ]);

    for (const [id, status] of [
      [closed, 409],
      [full, 409],
      [missing, 400],
      [free, 400],
      ['invalid', 400],
    ] as const) {
      expect((await change(saved.id, id)).status).toBe(status);
      expect(await read<Booking>(`/${saved.id}?locale=en`)).toEqual(saved);
      expect(
        (await read<BookingHistoryList>(`/${saved.id}/history?locale=en`))
          .items,
      ).toHaveLength(1);
      expect(await read(`/${saved.id}/count-options?locale=en`)).toMatchObject({
        heldSeats: 3,
        remainingSeats: 7,
      });
    }
  });

  it('rechecks passenger age using saved thresholds on the new date', async () => {
    const source = await departure(10, '2030-01-12', 5900000);
    await postgres.query(
      'UPDATE tours SET child_min_age = 2, adult_min_age = 14 WHERE id = $1',
      [tourId],
    );
    const saved = await simple(source, {
      childCount: 1,
      passengers: [
        { name: 'Child', ageGroup: 'child', dateOfBirth: '2016-01-13' },
      ],
    });
    await postgres.query('UPDATE tours SET adult_min_age = 12 WHERE id = $1', [
      tourId,
    ]);
    const beforeBirthday = await departure(10, '2030-01-11', 5900000);
    expect((await change(saved.id, beforeBirthday)).status).toBe(201);
    const birthday = await departure(10, '2030-01-13', 5900000);
    expect((await change(saved.id, birthday)).status).toBe(400);
    expect(await read<Booking>(`/${saved.id}?locale=en`)).toMatchObject({
      departureId: beforeBirthday,
      guestAgeRules: { adultMinAge: 14 },
    });
  });

  it('shortens pending holds to the Vietnam cutoff, keeps earlier holds and requires confirmation for today', async () => {
    const saved = await simple();
    const earlier = await departure(10, '2029-12-02');
    const later = await departure(10, '2030-02-01');
    const today = await departure(10, '2029-12-01');
    expect((await change(saved.id, earlier)).status).toBe(201);
    expect(await read<Booking>(`/${saved.id}?locale=vi`)).toMatchObject({
      holdExpiresAt: '2029-12-01T16:59:00.000Z',
    });
    expect((await change(saved.id, later)).status).toBe(201);
    expect(await read<Booking>(`/${saved.id}?locale=vi`)).toMatchObject({
      holdExpiresAt: '2029-12-01T16:59:00.000Z',
    });
    expect((await change(saved.id, today)).status).toBe(400);
    await fetch(`${base}/bookings/${saved.id}/confirm?locale=vi`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    expect((await change(saved.id, today)).status).toBe(201);

    try {
      now = new Date('2029-12-01T16:59:59Z');
      expect((await change(saved.id, later)).status).toBe(201);
      expect((await change(saved.id, today)).status).toBe(201);
      now = new Date('2029-12-01T17:00:00Z');
      expect((await change(saved.id, later)).status).toBe(409);
      expect(await read<Booking>(`/${saved.id}?locale=vi`)).toMatchObject({
        status: 'confirmed',
        departureId: today,
      });
    } finally {
      now = new Date('2029-12-01T03:00:00.000Z');
    }
  });

  it('accepts only one competing decision based on the same booking departure', async () => {
    const saved = await simple();
    const targets = [await departure(), await departure()];
    const move = (departureId: string) =>
      fetch(`${base}/bookings/${saved.id}/change-departure`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceDepartureId: saved.departureId,
          departureId,
        }),
      });
    const responses = await Promise.all(targets.map(move));

    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
    const winner = responses.findIndex(({ status }) => status === 201);

    expect((await move(targets[1 - winner])).status).toBe(409);
    expect(await read<Booking>(`/${saved.id}`)).toMatchObject({
      departureId: targets[winner],
      code: saved.code,
    });

    const { items } = await read<BookingHistoryList>(`/${saved.id}/history`);

    expect(
      items.filter(({ action }) => action === 'departure_changed'),
    ).toHaveLength(1);
  });

  it('serializes competing transfers for last seats and preserves the losing booking and both occupancies', async () => {
    const a = await simple();
    const b = await simple();
    const target = await departure(2);
    const responses = await Promise.all([
      change(a.id, target),
      change(b.id, target),
    ]);
    expect(responses.map((item) => item.status).sort()).toEqual([201, 409]);
    const winner = responses[0].status === 201 ? a : b;
    const loser = winner === a ? b : a;
    expect(await read<Booking>(`/${loser.id}?locale=vi`)).toEqual(loser);
    expect(await read(`/${loser.id}/count-options?locale=vi`)).toMatchObject({
      heldSeats: 2,
      remainingSeats: 8,
    });
    expect(await read(`/${winner.id}/count-options?locale=vi`)).toMatchObject({
      heldSeats: 2,
      remainingSeats: 0,
    });
    expect(
      (await read<BookingHistoryList>(`/${loser.id}/history?locale=vi`)).items,
    ).toHaveLength(1);
    const departures = await read<{
      items: { id: string; remainingSeats: number }[];
    }>('/departures?locale=en');
    expect(
      departures.items.find((item) => item.id === winner.departureId)
        ?.remainingSeats,
    ).toBe(10);
  });

  it('expires an overdue pending booking and refuses transfers without returning seats twice', async () => {
    const saved = await simple();
    const target = await departure();

    try {
      now = new Date('2029-12-02T03:00:00.000Z');
      expect((await change(saved.id, target)).status).toBe(409);
      expect((await change(saved.id, target)).status).toBe(409);
      expect(await read<Booking>(`/${saved.id}?locale=en`)).toMatchObject({
        status: 'cancelled',
        departureId: saved.departureId,
      });
      expect(await read(`/${saved.id}/count-options?locale=en`)).toMatchObject({
        heldSeats: 0,
        remainingSeats: 10,
      });
      const history = await read<BookingHistoryList>(
        `/${saved.id}/history?locale=en`,
      );
      expect(
        history.items.filter((item) => item.action === 'expired'),
      ).toHaveLength(1);
      expect(
        history.items.some((item) => item.action === 'departure_changed'),
      ).toBe(false);
    } finally {
      now = new Date('2029-12-01T03:00:00.000Z');
    }
  });
});

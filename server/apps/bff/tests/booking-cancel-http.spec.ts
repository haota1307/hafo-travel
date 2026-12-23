import type {
  Booking,
  BookingDepartureList,
  BookingDuplicateList,
  BookingHistoryList,
  BookingListResponse,
} from '@common/interfaces/grpc/booking/v1/booking';

import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';

describePostgres(
  'cancellation and rebooking over BFF HTTP and Booking gRPC',
  () => {
    const fixture = bookingFixture();
    const { postgres, body, create, departure } = fixture;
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
          ...(request.get('x-test-no-cancel') ? [] : ['booking.cancel']),
          ...(request.get('x-test-no-update') ? [] : ['booking.update']),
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

    it('cancels a closed departure once, records the reason and releases all seats', async () => {
      const trip = await departure();
      const saved = (await (
        await create({ ...body, departureId: trip })
      ).json()) as Booking;

      await postgres.query(
        "UPDATE departures SET status = 'closed' WHERE id = $1",
        [trip],
      );
      now = new Date('2029-12-01T03:01:00Z');

      const cancel = () =>
        fetch(`${base}/bookings/${saved.id}/cancel?locale=en`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-test-actor': 'cancel-staff',
          },
          body: JSON.stringify({
            reason: 'customer_requested',
            note: 'Requested by phone',
          }),
        });
      const results = await Promise.all([cancel(), cancel()]);

      expect(results.map((response) => response.status).sort()).toEqual([
        201, 409,
      ]);
      expect(await read<Booking>(`/${saved.id}`)).toMatchObject({
        code: saved.code,
        status: 'cancelled',
        cancellationReason: 'customer_requested',
        cancellationNote: 'Requested by phone',
        cancelledBy: 'cancel-staff',
        cancelledAt: now.toISOString(),
      });

      const history = await read<BookingHistoryList>(`/${saved.id}/history`);

      expect(history.items.map((item) => item.action)).toEqual([
        'created',
        'cancelled',
      ]);
      expect(history.items[1].actorUserId).toBe('cancel-staff');
      expect(JSON.parse(history.items[1].beforeJson ?? '{}')).toMatchObject({
        status: 'pending',
      });
      expect(JSON.parse(history.items[1].afterJson)).toMatchObject({
        cancellationReason: 'customer_requested',
      });

      await postgres.query(
        "UPDATE departures SET status = 'open' WHERE id = $1",
        [trip],
      );

      expect(
        (await read<BookingDepartureList>('/departures')).items.find(
          (item) => item.id === trip,
        ),
      ).toMatchObject({ heldSeats: 0, confirmedSeats: 0, remainingSeats: 10 });
    });
    it('requires cancellation permission and a supported reason, and keeps cancelled bookings read only', async () => {
      const trip = await departure();
      const saved = (await (
        await create({ ...body, departureId: trip })
      ).json()) as Booking;
      const cancel = (
        input: Record<string, unknown>,
        headers: Record<string, string> = {},
      ) =>
        fetch(`${base}/bookings/${saved.id}/cancel`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify(input),
        });

      expect(
        (await cancel({ reason: 'other' }, { 'x-test-no-cancel': 'true' }))
          .status,
      ).toBe(403);
      expect((await cancel({})).status).toBe(400);
      expect((await cancel({ reason: 'hold_expired' })).status).toBe(400);
      expect(
        (await read<BookingHistoryList>(`/${saved.id}/history`)).items,
      ).toHaveLength(1);
      expect((await cancel({ reason: 'duplicate' })).status).toBe(201);

      for (const action of ['confirm', 'extend-hold', 'adjust-price']) {
        const response = await fetch(`${base}/bookings/${saved.id}/${action}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            action === 'extend-hold'
              ? { holdExpiresAt: '2029-12-02T04:00:00Z' }
              : {},
          ),
        });

        expect([403, 409]).toContain(response.status);
      }

      expect(
        (await fetch(`${base}/bookings/${saved.id}`, { method: 'DELETE' }))
          .status,
      ).toBe(404);
      expect(
        (
          await fetch(`${base}/bookings/${saved.id}/passengers`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              passengers: [{ name: 'An', ageGroup: 'adult' }],
            }),
          })
        ).status,
      ).toBe(409);
      expect(
        (
          await fetch(`${base}/bookings/${saved.id}/restore`, {
            method: 'POST',
          })
        ).status,
      ).toBe(404);
      expect(
        (await read<BookingHistoryList>(`/${saved.id}/history`)).items,
      ).toHaveLength(2);
    });

    it('allows confirmed cancellation until the end of departure day in Vietnam, but rejects expired holds and later dates', async () => {
      now = new Date('2029-12-01T03:00:00Z');

      const trip = await departure(20);
      const saved = (await (
        await create({ ...body, departureId: trip })
      ).json()) as Booking;
      const later = (await (
        await create({ ...body, departureId: trip })
      ).json()) as Booking;
      const expired = (await (
        await create({
          ...body,
          departureId: trip,
          holdExpiresAt: '2029-12-01T04:00:00Z',
        })
      ).json()) as Booking;
      const action = (id: string, name: string) =>
        fetch(`${base}/bookings/${id}/${name}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: 'departure_cancelled' }),
        });

      expect((await action(saved.id, 'confirm')).status).toBe(201);
      expect((await action(later.id, 'confirm')).status).toBe(201);

      now = new Date('2029-12-01T04:00:00Z');

      expect((await action(expired.id, 'cancel')).status).toBe(409);
      expect(await read<Booking>(`/${expired.id}`)).toMatchObject({
        status: 'cancelled',
        cancellationReason: 'hold_expired',
      });

      await postgres.query(
        "UPDATE departures SET status = 'closed' WHERE id = $1",
        [trip],
      );
      now = new Date('2030-01-12T16:59:59.999Z');

      expect((await action(saved.id, 'cancel')).status).toBe(201);

      now = new Date('2030-01-12T17:00:00Z');

      expect((await action(later.id, 'cancel')).status).toBe(409);
      expect(await read<Booking>(`/${later.id}`)).toMatchObject({
        status: 'confirmed',
      });
      expect(
        (await read<BookingHistoryList>(`/${later.id}/history`)).items,
      ).toHaveLength(2);
    });

    it('creates a fresh booking from old information using current availability and prices without changing the source', async () => {
      now = new Date('2029-12-01T03:00:00Z');

      const trip = await departure(4);
      const old = (await (
        await create({
          ...body,
          departureId: trip,
          passengers: [{ name: 'An', ageGroup: 'adult' }],
        })
      ).json()) as Booking;
      const cancelled = await fetch(`${base}/bookings/${old.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'unpaid' }),
      });

      expect(cancelled.status).toBe(201);

      const source = await read<Booking>(`/${old.id}`);

      expect(
        await read<BookingDuplicateList>(
          `/duplicates?departureId=${trip}&email=an%40example.com`,
        ),
      ).toEqual({ items: [] });

      const input = {
        ...body,
        departureId: trip,
        passengers: source.passengers.map((passenger) => ({
          ...passenger,
          dateOfBirth: passenger.dateOfBirth || undefined,
          gender: passenger.gender || undefined,
        })),
      };

      expect((await create(input, { 'x-test-read-only': 'true' })).status).toBe(
        403,
      );

      await postgres.query(
        "UPDATE departures SET status = 'closed' WHERE id = $1",
        [trip],
      );

      expect((await create(input)).status).toBe(400);

      await postgres.query(
        "UPDATE departures SET status = 'open', price_vnd = 8000000 WHERE id = $1",
        [trip],
      );

      const response = await create(input);

      expect(response.status).toBe(201);

      const fresh = (await response.json()) as Booking;

      expect(fresh.id).not.toBe(old.id);
      expect(fresh.code).not.toBe(old.code);
      expect(
        await read<BookingDuplicateList>(
          `/duplicates?departureId=${trip}&email=an%40example.com`,
        ),
      ).toEqual({ items: [{ id: fresh.id, code: fresh.code }] });
      expect(fresh).toMatchObject({
        name: old.name,
        email: old.email,
        passengers: [
          {
            name: old.passengers[0].name,
            ageGroup: old.passengers[0].ageGroup,
          },
        ],
        adultPriceVnd: 8000000,
        status: 'pending',
      });
      expect(fresh.passengers[0].id).toEqual(expect.any(String));
      expect(fresh.passengers[0].id).not.toBe(old.passengers[0].id);
      expect((await create(input)).status).toBe(409);
      expect(await read<Booking>(`/${old.id}`)).toEqual(source);
      expect(
        (await read<BookingHistoryList>(`/${old.id}/history`)).items,
      ).toHaveLength(2);
      expect(
        (await read<BookingDepartureList>('/departures')).items.find(
          (item) => item.id === trip,
        ),
      ).toMatchObject({ heldSeats: 4, confirmedSeats: 0, remainingSeats: 0 });
    });
  },
);

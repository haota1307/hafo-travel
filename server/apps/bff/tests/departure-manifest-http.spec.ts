import { randomUUID } from 'node:crypto';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import type {
  Booking,
  BookingHistoryList,
  DepartureOperationHistoryResponse,
  DepartureManifestResponse,
} from '@common/interfaces/grpc/booking/v1/booking';

import { DepartureOperationsController } from '@bff/booking/controllers/departure-operations.controller';
import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';

import { DepartureOperationsRpcController } from '@booking/departure-operations/controllers/departure-operations.controller';
import { DepartureOperationsRepository } from '@booking/departure-operations/repositories/departure-operations.repository';
import { DepartureOperatorRepository } from '@booking/departure-operations/repositories/departure-operator.repository';
import { DepartureOperationsService } from '@booking/departure-operations/services/departure-operations.service';

describePostgres('departure manifest over BFF HTTP and Booking gRPC', () => {
  const fixture = bookingFixture();
  let base: string;
  let now = new Date('2029-12-02T08:00:00Z');

  beforeAll(async () => {
    await fixture.initialize();
    base = await fixture.start({
      now: () => now,
      rpc: {
        controllers: [DepartureOperationsRpcController],
        providers: [
          DepartureOperationsRepository,
          DepartureOperationsService,
          DepartureOperatorRepository,
        ],
      },
      http: {
        controllers: [
          DepartureOperationsController,
          CustomerBookingsController,
        ],
        providers: [
          {
            provide: GRPC_SERVICES.IDENTITY_SERVICE,
            useValue: { getService: () => ({}) },
          },
        ],
      },
      permissions: (request) => [
        'UI:dashboard/bookings',
        'booking.create',
        'booking.confirm',
        'booking.cancel',
        'booking.get_all',
        'booking.change_departure',
        ...(request.get('x-test-no-update') ? [] : ['booking.update']),
        ...(request.get('x-test-customer') ||
        request.get('x-test-no-operations')
          ? []
          : [
              'UI:dashboard/departure-operations',
              'departure_operation.get_all',
              'departure_operation.get_detail',
            ]),
      ],
    });
  }, 20_000);

  afterAll(fixture.close, 20_000);

  function get(path: string, headers?: Record<string, string>) {
    return fetch(`${base}/departure-operations${path}`, { headers });
  }

  function bookAction(id: string, action: string, body: object = {}) {
    return fetch(`${base}/bookings/${id}/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  function updatePassengers(
    departureId: string,
    bookingId: string,
    body: object,
    headers: Record<string, string> = {},
  ) {
    return fetch(
      `${base}/departure-operations/${departureId}/manifest/${bookingId}/passengers?locale=vi`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body),
      },
    );
  }

  it('matches seat counts by age group, includes unpaid confirmed bookings and excludes holds', async () => {
    const departureId = await fixture.departure(16, '2029-12-08', 1000, 0);
    const next = await fixture.departure(16, '2029-12-09');
    const input = {
      ...fixture.body,
      departureId,
      adultCount: 2,
      childCount: 2,
      infantCount: 1,
      passengers: [
        { name: 'Nguyễn Văn Bình', ageGroup: 'adult' },
        { name: 'Nguyễn Văn Bình', ageGroup: 'adult' },
        { name: 'Nguyễn Quỳnh', ageGroup: 'child' },
      ],
    };
    const created = await fixture.create(input);
    expect(created.status).toBe(201);

    const booking = (await created.json()) as Booking;
    expect((await bookAction(booking.id, 'confirm')).status).toBe(201);
    expect(
      (await fixture.create({ ...fixture.body, departureId })).status,
    ).toBe(201);

    const requestId = randomUUID();
    await fixture.postgres.query(
      `INSERT INTO booking_customer_requests
         (id, booking_id, type, status, reason, created_at, expires_on, proposed_departure_id,
          proposed_departure_date, proposed_total_vnd, price_difference_vnd)
       VALUES ($1, $2, 'departure_change', 'pending', 'Change requested', $3, '2029-12-07',
          $4, '2029-12-09', 15800000, -2000)`,
      [requestId, booking.id, now, next],
    );

    const path = `/${departureId}/manifest`;
    const response = await get(path);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const manifest = await response.json();

    expect(manifest).toEqual({
      groups: [
        expect.objectContaining({
          bookingId: booking.id,
          bookingCode: booking.code,
          contactName: fixture.body.name,
          remainingVnd: 15802000,
          pendingRequest: { id: requestId, type: 'departure_change' },
          rows: [
            {
              key: booking.passengers[0].id,
              passengerId: booking.passengers[0].id,
              name: 'Nguyễn Văn Bình',
              ageGroup: 'adult',
              attendanceStatus: 'unmarked',
            },
            {
              key: booking.passengers[1].id,
              passengerId: booking.passengers[1].id,
              name: 'Nguyễn Văn Bình',
              ageGroup: 'adult',
              attendanceStatus: 'unmarked',
            },
            {
              key: booking.passengers[2].id,
              passengerId: booking.passengers[2].id,
              name: 'Nguyễn Quỳnh',
              ageGroup: 'child',
              attendanceStatus: 'unmarked',
            },
            {
              key: `${booking.id}:child:1`,
              slotKey: `${booking.id}:child:1`,
              ageGroup: 'child',
              attendanceStatus: 'unmarked',
            },
            {
              key: `${booking.id}:infant:1`,
              slotKey: `${booking.id}:infant:1`,
              ageGroup: 'infant',
              attendanceStatus: 'unmarked',
            },
          ],
        }),
      ],
    });
    expect(await (await get(path)).json()).toEqual(manifest);
    expect(await (await get(`/${next}/manifest`)).json()).toEqual({
      groups: [],
    });
    expect(await (await get(`/${departureId}`)).json()).toMatchObject({
      confirmedSeats: 5,
      completePassengers: 3,
      missingPassengers: 2,
    });
    expect(await (await get('?missingPassengers=true')).json()).toMatchObject({
      total: 1,
      items: [
        {
          id: departureId,
          confirmedSeats: 5,
          completePassengers: 3,
          missingPassengers: 2,
        },
      ],
    });

    now = new Date('2029-12-06T17:00:00Z');
    const expired = (await (
      await get(path)
    ).json()) as DepartureManifestResponse;
    expect(expired.groups[0].pendingRequest ?? null).toBeNull();

    expect(
      (await bookAction(booking.id, 'cancel', { reason: 'customer_requested' }))
        .status,
    ).toBe(201);
    expect(await (await get(path)).json()).toEqual({ groups: [] });
    expect(await (await get('?missingPassengers=true')).json()).toEqual({
      items: [],
      total: 0,
    });
  });

  it('moves confirmed passengers only after the departure change succeeds', async () => {
    const source = await fixture.departure(16, '2030-01-02', 1000, 0);
    const invalid = await fixture.departure(1, '2030-01-03');
    const target = await fixture.departure(16, '2030-01-03', 1000, 0);
    const created = await fixture.create({
      ...fixture.body,
      departureId: source,
      passengers: [{ name: 'Passenger', ageGroup: 'adult' }],
    });
    expect(created.status).toBe(201);
    const booking = (await created.json()) as Booking;
    expect((await bookAction(booking.id, 'confirm')).status).toBe(201);

    const original = await (await get(`/${source}/manifest`)).json();

    expect(
      (
        await bookAction(booking.id, 'change-departure', {
          departureId: invalid,
        })
      ).status,
    ).toBe(409);
    expect(await (await get(`/${source}/manifest`)).json()).toEqual(original);
    expect(await (await get(`/${invalid}/manifest`)).json()).toEqual({
      groups: [],
    });

    expect(
      (
        await bookAction(booking.id, 'change-departure', {
          departureId: target,
        })
      ).status,
    ).toBe(201);
    expect(await (await get(`/${source}/manifest`)).json()).toEqual({
      groups: [],
    });
    expect(await (await get(`/${target}/manifest`)).json()).toEqual(original);
  });

  it('includes bookings with deposits and free bookings, and uses only retained payments', async () => {
    const departureId = await fixture.departure(10, '2030-01-05');
    const input = {
      ...fixture.body,
      departureId,
      adultCount: 1,
      childCount: 0,
      infantCount: 0,
      passengers: [{ name: 'Passenger', ageGroup: 'adult' }],
    };
    const result = await fixture.create(input);
    expect(result.status).toBe(201);
    const paid = (await result.json()) as Booking;
    expect((await bookAction(paid.id, 'confirm')).status).toBe(201);

    for (const [paymentType, amount, voided] of [
      ['deposit', 3000000, false],
      ['supplement', 1000000, true],
    ] as const) {
      const collectionId = randomUUID();
      await fixture.postgres.query(
        `INSERT INTO booking_collections
          (id, booking_id, amount, payment_type, created_by, created_at, idempotency_key, fingerprint)
          VALUES ($1, $2, $3, $4, 'staff', $5, $6, '')`,
        [collectionId, paid.id, amount, paymentType, now, randomUUID()],
      );
      await fixture.postgres.query(
        `INSERT INTO booking_receipts (collection_id, payment_id, transaction_id, status_version, voided)
          VALUES ($1, $2, $3, 1, $4)`,
        [collectionId, randomUUID(), randomUUID(), voided],
      );
    }

    await fixture.postgres.query(
      'UPDATE departures SET price_vnd = 0 WHERE id = $1',
      [departureId],
    );
    const other = await fixture.create({
      ...input,
      email: 'another@example.com',
    });
    expect(other.status).toBe(201);
    const free = (await other.json()) as Booking;
    expect(free.status).toBe('confirmed');

    expect(await (await get(`/${departureId}/manifest`)).json()).toMatchObject({
      groups: [
        {
          bookingId: paid.id,
          remainingVnd: 4900000,
          rows: [{ name: 'Passenger' }],
        },
        { bookingId: free.id, remainingVnd: 0, rows: [{ name: 'Passenger' }] },
      ],
    });
  });

  it('enforces permissions independently of access to a booking', async () => {
    expect(
      (
        await get(`/${fixture.departureId}/manifest`, {
          'x-test-customer': '1',
        })
      ).status,
    ).toBe(403);
    expect((await get(`/${randomUUID()}/manifest`)).status).toBe(404);
    expect((await get('?missingPassengers=anything')).status).toBe(400);
  });

  it('manages passengers from their current departure and preserves booking seats and history', async () => {
    const departureId = await fixture.departure(16, '2030-01-16');
    const target = await fixture.departure(16, '2030-01-17');
    const created = await fixture.create({
      ...fixture.body,
      departureId,
      adultCount: 1,
      childCount: 1,
      infantCount: 0,
      customerUserId: 'manifest-booking-owner',
      passengers: [{ name: 'Nguyễn An', ageGroup: 'adult' }],
    });
    expect(created.status).toBe(201);
    const booking = (await created.json()) as Booking;
    const adultId = booking.passengers[0].id;
    const path = `/${departureId}/manifest`;
    const add = {
      action: 'add',
      passenger: {
        name: 'Nguyễn Lan',
        ageGroup: 'child',
        note: 'Ghi chú nội bộ',
      },
    };

    expect((await updatePassengers(departureId, booking.id, add)).status).toBe(
      409,
    );
    expect((await bookAction(booking.id, 'confirm')).status).toBe(201);

    for (const header of ['x-test-no-update', 'x-test-no-operations']) {
      expect(
        (
          await updatePassengers(departureId, booking.id, add, {
            [header]: '1',
          })
        ).status,
      ).toBe(403);
    }

    expect((await updatePassengers(target, booking.id, add)).status).toBe(409);
    expect(
      (
        await updatePassengers(departureId, booking.id, {
          ...add,
          passenger: { ...add.passenger, dateOfBirth: '2000-01-01' },
        })
      ).status,
    ).toBe(400);
    expect((await updatePassengers(departureId, booking.id, add)).status).toBe(
      204,
    );
    expect(await (await get(`/${departureId}`)).json()).toMatchObject({
      confirmedSeats: 2,
      completePassengers: 2,
      missingPassengers: 0,
    });
    const customer = await fetch(`${base}/account/bookings/${booking.id}`, {
      headers: {
        'x-test-actor': 'manifest-booking-owner',
        'x-test-customer': '1',
      },
    });
    expect(customer.status).toBe(200);
    const customerBooking = (await customer.json()) as Booking;
    expect(customerBooking.passengers).toEqual([
      expect.objectContaining({ name: 'Nguyễn An' }),
      expect.objectContaining({ name: 'Nguyễn Lan' }),
    ]);
    expect(customerBooking.passengers[1]).not.toHaveProperty('note');
    expect((await updatePassengers(departureId, booking.id, add)).status).toBe(
      400,
    );

    const edit = {
      action: 'edit',
      passengerId: adultId,
      passenger: { name: 'Nguyễn Văn An', ageGroup: 'adult' },
    };
    expect((await updatePassengers(departureId, booking.id, edit)).status).toBe(
      204,
    );
    expect(await (await get(path)).json()).toMatchObject({
      groups: [
        {
          rows: [
            { passengerId: adultId, name: 'Nguyễn Văn An' },
            { name: 'Nguyễn Lan', note: 'Ghi chú nội bộ' },
          ],
        },
      ],
    });

    const replace = {
      ...edit,
      action: 'replace',
      passenger: { name: 'Trần Cường', ageGroup: 'adult' },
    };
    expect(
      (await updatePassengers(departureId, booking.id, replace)).status,
    ).toBe(204);
    expect((await updatePassengers(departureId, booking.id, edit)).status).toBe(
      409,
    );
    const saved = (await (
      await fetch(`${base}/bookings/${booking.id}`)
    ).json()) as Booking;
    expect(saved.passengers[0]).toMatchObject({ name: 'Trần Cường' });
    const newId = saved.passengers[0].id;
    expect(newId).toBeDefined();
    expect(newId).not.toBe(adultId);
    expect(
      (
        await updatePassengers(departureId, booking.id, {
          action: 'remove',
          passengerId: newId,
        })
      ).status,
    ).toBe(204);
    expect(await (await get(path)).json()).toMatchObject({
      groups: [
        {
          rows: [
            { ageGroup: 'adult', slotKey: `${booking.id}:adult:1` },
            { name: 'Nguyễn Lan' },
          ],
        },
      ],
    });
    expect(await (await get(`/${departureId}`)).json()).toMatchObject({
      confirmedSeats: 2,
      completePassengers: 1,
      missingPassengers: 1,
    });

    const history = (await (
      await get(`/${departureId}/history`)
    ).json()) as DepartureOperationHistoryResponse;
    expect(history.items).toHaveLength(4);
    expect(history.items).toEqual(
      expect.arrayContaining(
        ['added', 'edited', 'replaced', 'removed'].map((verb) =>
          expect.objectContaining({
            action: `passenger_${verb}`,
            actorUserId: 'booking-staff',
          }),
        ),
      ),
    );
    const replacement = history.items.find(
      ({ action }) => action === 'passenger_replaced',
    );
    expect(JSON.parse(replacement?.detailsJson ?? '{}')).toMatchObject({
      bookingCode: booking.code,
      before: { id: adultId, name: 'Nguyễn Văn An' },
      after: { id: newId, name: 'Trần Cường' },
    });
    const bookHistory = (await (
      await fetch(`${base}/bookings/${booking.id}/history`)
    ).json()) as BookingHistoryList;
    expect(
      bookHistory.items
        .filter(({ action }) => action === 'passengers_updated')
        .map(({ actorUserId }) => actorUserId),
    ).toEqual(Array(4).fill('booking-staff'));

    expect(
      (
        await bookAction(booking.id, 'change-departure', {
          departureId: target,
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await updatePassengers(departureId, booking.id, {
          action: 'remove',
          passengerId: saved.passengers[1].id,
        })
      ).status,
    ).toBe(409);
    expect(await (await get(`/${target}/manifest`)).json()).toMatchObject({
      groups: [{ rows: [{ ageGroup: 'adult' }, { name: 'Nguyễn Lan' }] }],
    });

    now = new Date('2030-01-18T00:00:00Z');
    expect(
      (
        await updatePassengers(target, booking.id, {
          ...add,
          passenger: { name: 'Guest', ageGroup: 'adult' },
        })
      ).status,
    ).toBe(409);
  });

  it('rejects a manifest edit that waits while the booking moves', async () => {
    now = new Date('2030-01-18T08:00:00Z');
    const source = await fixture.departure(16, '2030-01-21');
    const target = await fixture.departure(16, '2030-01-22');
    const created = await fixture.create({
      ...fixture.body,
      departureId: source,
      adultCount: 1,
      childCount: 0,
      infantCount: 0,
      passengers: [{ name: 'Original', ageGroup: 'adult' }],
    });
    expect(created.status).toBe(201);
    const booking = (await created.json()) as Booking;
    expect((await bookAction(booking.id, 'confirm')).status).toBe(201);

    const blocker = fixture.postgres.createQueryRunner();
    await blocker.connect();
    await blocker.startTransaction();

    let move: Promise<Response> | undefined;
    let edit: Promise<Response> | undefined;

    try {
      await blocker.query(
        'SELECT id FROM departures WHERE id = $1 FOR UPDATE',
        [source],
      );
      const [{ pid }] = await blocker.manager.query<{ pid: number }[]>(
        'SELECT pg_backend_pid() AS pid',
      );
      const waitForRequests = async (count: number) => {
        const deadline = Date.now() + 5000;

        while (Date.now() < deadline) {
          const [{ waiting }] = await fixture.postgres.query<
            { waiting: number }[]
          >(
            `SELECT count(*)::integer AS waiting FROM pg_stat_activity
             WHERE $1 = ANY(pg_blocking_pids(pid)) OR EXISTS (
               SELECT 1 FROM unnest(pg_blocking_pids(pid)) AS blocked(pid)
               WHERE $1 = ANY(pg_blocking_pids(blocked.pid))
             )`,
            [pid],
          );

          if (waiting >= count) {
            return;
          }

          await new Promise((resolve) => setTimeout(resolve, 10));
        }

        throw new Error('Booking requests did not wait for the departure lock');
      };

      move = bookAction(booking.id, 'change-departure', {
        departureId: target,
      });
      await waitForRequests(1);
      edit = updatePassengers(source, booking.id, {
        action: 'edit',
        passengerId: booking.passengers[0].id,
        passenger: { name: 'Stale edit', ageGroup: 'adult' },
      });
      await waitForRequests(2);
    } finally {
      await blocker.rollbackTransaction();
      await blocker.release();
    }

    expect((await move)?.status).toBe(201);
    expect((await edit)?.status).toBe(409);
    expect(await (await get(`/${target}/manifest`)).json()).toMatchObject({
      groups: [
        { rows: [{ passengerId: booking.passengers[0].id, name: 'Original' }] },
      ],
    });
    expect(await (await get(`/${source}/manifest`)).json()).toEqual({
      groups: [],
    });
    expect(await (await get(`/${source}/history`)).json()).toEqual({
      items: [],
    });
  });
});

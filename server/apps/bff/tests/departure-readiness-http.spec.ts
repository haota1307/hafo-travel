import { of } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { DepartureEntity } from '@common/entities/departure.entity';
import { TourEntity } from '@common/entities/tour.entity';
import type {
  Booking,
  DepartureReadiness,
  DepartureManifestResponse,
  DepartureOperationHistoryResponse,
} from '@common/interfaces/grpc/booking/v1/booking';

import { DeparturesController } from '@bff/booking/controllers/departures.controller';
import { DepartureReadinessController } from '@bff/booking/controllers/departure-readiness.controller';
import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import { DepartureOperationsController } from '@bff/booking/controllers/departure-operations.controller';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';

import { DepartureController } from '@booking/departure/controllers/departure.controller';
import { DepartureRepository } from '@booking/departure/repositories/departure.repository';
import { DepartureService } from '@booking/departure/services/departure.service';
import { DepartureOperationsRpcController } from '@booking/departure-operations/controllers/departure-operations.controller';
import { DepartureReadinessRpcController } from '@booking/departure-operations/controllers/departure-readiness.controller';
import { DepartureOperatorRepository } from '@booking/departure-operations/repositories/departure-operator.repository';
import { DepartureOperationsRepository } from '@booking/departure-operations/repositories/departure-operations.repository';
import { DepartureOperationsService } from '@booking/departure-operations/services/departure-operations.service';

describePostgres('departure readiness over BFF HTTP and Booking gRPC', () => {
  const fixture = bookingFixture({ entities: [DepartureEntity, TourEntity] });
  let base: string;
  let now: Date;

  beforeAll(async () => {
    await fixture.initialize();
    base = await fixture.start({
      now: () => now,
      rpc: {
        controllers: [
          DepartureController,
          DepartureOperationsRpcController,
          DepartureReadinessRpcController,
        ],
        providers: [
          DepartureRepository,
          DepartureService,
          DepartureOperationsRepository,
          DepartureOperatorRepository,
          DepartureOperationsService,
        ],
      },
      http: {
        controllers: [
          DeparturesController,
          DepartureOperationsController,
          DepartureReadinessController,
          CustomerBookingsController,
        ],
        providers: [
          {
            provide: GRPC_SERVICES.IDENTITY_SERVICE,
            useValue: {
              getService: () => ({
                listDepartureOperators: () => of({ items: [] }),
              }),
            },
          },
        ],
      },
      permissions: (request) =>
        request.get('x-test-actor')
          ? []
          : [
              'UI:dashboard/departure-operations',
              'departure_operation.get_all',
              'departure_operation.get_detail',
              ...(request.get('x-test-view-only')
                ? []
                : ['departure_operation.confirm']),
              ...(request.get('x-test-no-reopen')
                ? []
                : ['departure_operation.reopen']),
              ...(request.get('x-test-operations-only')
                ? []
                : [
                    'departure_operation.update',
                    'departure_operation.attendance',
                    'UI:dashboard/bookings',
                    'booking.get_all',
                    'booking.create',
                    'booking.get_detail',
                    'booking.update',
                    'UI:dashboard/departures',
                    'departure.get_all',
                    'departure.update',
                    'booking.confirm',
                    'booking.cancel',
                    'booking.change_departure',
                  ]),
            ],
    });
  }, 20_000);

  beforeEach(() => {
    now = new Date('2030-01-11T14:00:00.000Z');
  });

  afterAll(fixture.close, 20_000);

  function post(path: string, body: unknown, headers = {}) {
    return write('POST', path, body, headers);
  }

  function write(method: string, path: string, body: unknown, headers = {}) {
    return fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  }

  async function startGathering(departureId: string) {
    const path = '/departure-operations/' + departureId;
    const meeting = await fetch(base + path + '/meeting', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        date: '2030-01-11',
        time: '22:00',
        locationName: 'Central station',
        address: '1 Station Square',
        contactPhone: '+84 901 234 567',
      }),
    });
    expect(meeting.status).toBe(200);
    expect((await post(path + '/start-gathering', {})).status).toBe(204);
  }

  function readiness(
    id: string,
    headers: Record<string, string> = { 'x-test-operations-only': '1' },
  ) {
    return fetch(base + '/departure-operations/' + id + '/readiness', {
      headers,
    });
  }

  async function create(departureId: string, extra = {}) {
    const response = await fixture.create({
      ...fixture.body,
      departureId,
      ...extra,
    });
    expect(response.status).toBe(201);

    return (await response.json()) as Booking;
  }

  it('reopens a departed trip for attendance with a reason and keeps sales closed', async () => {
    const departureId = await fixture.departure();
    const booking = await create(departureId);
    const path = '/departure-operations/' + departureId;
    const reason = 'Correct the passenger count';

    expect(
      (await post('/bookings/' + booking.id + '/confirm', {})).status,
    ).toBe(201);
    expect((await post(path + '/reopen', { reason })).status).toBe(409);
    await startGathering(departureId);

    const reviewed = (await (
      await readiness(departureId)
    ).json()) as DepartureReadiness;
    expect(
      (
        await post(path + '/confirm', {
          manifestRevision: reviewed.manifestRevision,
          confirmedAbsentCount: reviewed.unmarkedPassengers,
        })
      ).status,
    ).toBe(204);
    expect(
      (await post(path + '/reopen', { reason }, { 'x-test-no-reopen': '1' }))
        .status,
    ).toBe(403);
    expect((await post(path + '/reopen', { reason: '   ' })).status).toBe(400);
    expect(
      (await post(path + '/reopen', { reason: '  ' + reason + '  ' })).status,
    ).toBe(204);
    expect(
      await (await fetch(base + '/departures/' + departureId)).json(),
    ).toMatchObject({ operationStatus: 'gathering', status: 'closed' });

    const updated = (await (
      await readiness(departureId)
    ).json()) as DepartureReadiness;
    expect(updated.unmarkedPassengers).toBe(0);
    expect(updated.manifestRevision).not.toBe(reviewed.manifestRevision);
    const history = (await (
      await fetch(base + path + '/history')
    ).json()) as DepartureOperationHistoryResponse;
    expect(history.items).toContainEqual(
      expect.objectContaining({
        action: 'departure_reopened',
        actorUserId: 'booking-staff',
        detailsJson: expect.stringContaining(reason),
      }),
    );
    const [audit] = await fixture.postgres.query<{ event: unknown }[]>(
      `SELECT event FROM audit_outbox
        WHERE event->'target'->>'id' = $1 AND event->>'action' = 'departure.reopen'`,
      [departureId],
    );
    expect(audit?.event).toMatchObject({
      actor: { userId: 'booking-staff' },
      changes: {
        details: {
          fields: [
            { name: 'operationStatus', before: 'departed', after: 'gathering' },
            { name: 'reopenReason' },
          ],
        },
      },
    });
    const manifest = (await (
      await fetch(base + path + '/manifest')
    ).json()) as DepartureManifestResponse;
    expect(
      manifest.groups[0].rows.every((row) => row.attendanceStatus === 'absent'),
    ).toBe(true);
    expect(
      (
        await write('PUT', path + '/attendance', {
          bookingId: booking.id,
          rowKey: manifest.groups[0].rows[0].key,
          status: 'unmarked',
        })
      ).status,
    ).toBe(204);
    const corrected = (await (
      await readiness(departureId)
    ).json()) as DepartureReadiness;
    expect(corrected.unmarkedPassengers).toBe(1);

    expect(
      (
        await post(path + '/confirm', {
          manifestRevision: corrected.manifestRevision,
          confirmedAbsentCount: corrected.unmarkedPassengers,
        })
      ).status,
    ).toBe(204);
  });

  it('confirms the reviewed manifest, marks empty seats absent and closes sales', async () => {
    const departureId = await fixture.departure();
    const booking = await create(departureId);
    expect(
      (await post('/bookings/' + booking.id + '/confirm', {})).status,
    ).toBe(201);
    const bookingPath = '/bookings/' + booking.id;
    const passengers = [{ name: 'Thanh Nguyen', ageGroup: 'adult' }];
    expect(
      (await write('PATCH', bookingPath + '/passengers', { passengers }))
        .status,
    ).toBe(200);
    await startGathering(departureId);

    const path = '/departure-operations/' + departureId;
    const manifest = (await (
      await fetch(base + path + '/manifest')
    ).json()) as DepartureManifestResponse;
    expect(
      (
        await write('PUT', path + '/attendance', {
          bookingId: booking.id,
          rowKey: manifest.groups[0].rows[0].key,
          status: 'present',
        })
      ).status,
    ).toBe(204);
    const reviewed = (await (
      await readiness(departureId)
    ).json()) as DepartureReadiness;
    const request = {
      manifestRevision: reviewed.manifestRevision,
      confirmedAbsentCount: reviewed.unmarkedPassengers,
    };

    expect(
      (await post(path + '/confirm', request, { 'x-test-view-only': '1' }))
        .status,
    ).toBe(403);
    expect(
      (await post(path + '/confirm', { ...request, confirmedAbsentCount: 0 }))
        .status,
    ).toBe(409);
    const confirmed = await post(path + '/confirm', request);
    expect({ status: confirmed.status, body: await confirmed.text() }).toEqual({
      status: 204,
      body: '',
    });
    expect(await (await fetch(base + path)).json()).toMatchObject({
      operationStatus: 'departed',
      presentPassengers: 1,
      absentPassengers: 3,
    });
    expect(await (await fetch(base + path + '/manifest')).json()).toMatchObject(
      {
        groups: [
          {
            bookingId: booking.id,
            rows: ['present', 'absent', 'absent', 'absent'].map(
              (attendanceStatus) => ({ attendanceStatus }),
            ),
          },
        ],
      },
    );
    expect(await (await fetch(base + path + '/history')).json()).toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({ action: 'departure_confirmed' }),
      ]),
    });

    expect(
      await (await fetch(base + '/departures/' + departureId)).json(),
    ).toMatchObject({ status: 'closed' });
    expect(
      await fixture.postgres.query(
        "SELECT event FROM audit_outbox WHERE event->'target'->>'id' = $1 AND event->>'action' = 'departure.confirm'",
        [departureId],
      ),
    ).toHaveLength(1);

    const otherDeparture = await fixture.departure();
    const otherBooking = await create(otherDeparture);
    const changes = [
      write('PATCH', '/departures/bulk-status', {
        ids: [departureId],
        status: 'open',
      }),
      write('PATCH', '/departures/' + departureId, {
        tourId: fixture.tourId,
        departureDate: '2030-01-12',
        capacity: 16,
        priceVnd: 7900000,
        status: 'open',
      }),
      post(bookingPath + '/cancel', { reason: 'customer_requested' }),
      post(bookingPath + '/change-departure', { departureId: otherDeparture }),
      post('/bookings/' + otherBooking.id + '/change-departure', {
        departureId,
      }),
      write('PATCH', bookingPath + '/counts', {
        adultCount: 1,
        childCount: 1,
        infantCount: 1,
        reason: 'Reduction',
      }),
      write('PATCH', bookingPath + '/passengers', { passengers: [] }),
      write('PUT', path + '/attendance', {
        bookingId: booking.id,
        status: 'unmarked',
      }),
    ];
    expect((await Promise.all(changes)).map(({ status }) => status)).toEqual(
      Array(8).fill(409),
    );
    expect(
      (await fixture.create({ ...fixture.body, departureId })).status,
    ).toBe(400);
    expect(await (await fetch(base + bookingPath)).json()).toMatchObject({
      status: 'confirmed',
      departureOperationStatus: 'departed',
    });
  });

  it('refreshes the passenger snapshot after waiting for a concurrent passenger edit', async () => {
    const departureId = await fixture.departure();
    const booking = await create(departureId);
    const bookingPath = '/bookings/' + booking.id;
    const path = '/departure-operations/' + departureId;
    expect((await post(bookingPath + '/confirm', {})).status).toBe(201);
    await startGathering(departureId);

    const reviewed = (await (
      await readiness(departureId)
    ).json()) as DepartureReadiness;
    const blocker = fixture.postgres.createQueryRunner();
    await blocker.connect();
    await blocker.startTransaction();
    await blocker.query('SELECT id FROM departures WHERE id = $1 FOR UPDATE', [
      departureId,
    ]);
    const [{ pid }] = await blocker.query('SELECT pg_backend_pid() AS pid');
    const waitForBlocked = async (count: number) => {
      const deadline = Date.now() + 5000;

      while (Date.now() < deadline) {
        const [{ waiting }] = await fixture.postgres.query<
          { waiting: number }[]
        >(
          `SELECT count(*)::integer AS waiting FROM pg_stat_activity
             WHERE $1 = ANY(pg_blocking_pids(pid)) OR EXISTS (
               SELECT 1 FROM unnest(pg_blocking_pids(pid)) blocked(pid)
               WHERE $1 = ANY(pg_blocking_pids(blocked.pid))
             )`,
          [pid],
        );

        if (waiting >= count) {
          return;
        }

        await new Promise((resolve) => setTimeout(resolve, 10));
      }

      throw new Error('Departure requests did not wait for the departure lock');
    };

    const edited = write('PATCH', bookingPath + '/passengers', {
      passengers: [{ name: 'Newly named guest', ageGroup: 'adult' }],
    });
    let confirmed: Promise<Response> | undefined;

    try {
      await waitForBlocked(1);
      confirmed = post(path + '/confirm', {
        manifestRevision: reviewed.manifestRevision,
        confirmedAbsentCount: reviewed.unmarkedPassengers,
      });
      await waitForBlocked(2);
      await blocker.commitTransaction();

      expect((await edited).status).toBe(200);
      const response = await confirmed;
      expect(response.status).toBe(409);
      expect(await response.json()).toMatchObject({
        message: 'DEPARTURE_MANIFEST_CHANGED',
      });
    } finally {
      if (blocker.isTransactionActive) {
        await blocker.rollbackTransaction();
      }

      await blocker.release();
      await Promise.allSettled([edited, confirmed]);
    }

    expect(await (await fetch(base + path)).json()).toMatchObject({
      operationStatus: 'gathering',
      unmarkedPassengers: 4,
      absentPassengers: 0,
    });
  });

  it('rolls back absent attendance and both statuses when the sale update fails', async () => {
    const departureId = await fixture.departure();
    const booking = await create(departureId);
    expect(
      (await post('/bookings/' + booking.id + '/confirm', {})).status,
    ).toBe(201);
    await startGathering(departureId);

    const path = '/departure-operations/' + departureId;
    const reviewed = (await (
      await readiness(departureId)
    ).json()) as DepartureReadiness;
    await fixture.postgres.query(
      "ALTER TABLE departures ADD CONSTRAINT reject_departure_confirmation CHECK (operation_status <> 'departed') NOT VALID",
    );

    try {
      const failed = await post(path + '/confirm', {
        manifestRevision: reviewed.manifestRevision,
        confirmedAbsentCount: reviewed.unmarkedPassengers,
      });
      expect(failed.status).toBe(500);
    } finally {
      await fixture.postgres.query(
        'ALTER TABLE departures DROP CONSTRAINT reject_departure_confirmation',
      );
    }

    expect(await (await fetch(base + path)).json()).toMatchObject({
      operationStatus: 'gathering',
      unmarkedPassengers: 4,
      absentPassengers: 0,
    });
    expect(
      await (await fetch(base + '/departures/' + departureId)).json(),
    ).toMatchObject({ status: 'open' });
    expect(await (await fetch(base + path + '/history')).json()).toMatchObject({
      items: expect.not.arrayContaining([
        expect.objectContaining({ action: 'departure_confirmed' }),
      ]),
    });
  });

  it('reports a live hold until 23:59 in Vietnam, then permits a review with unnamed passengers and unpaid confirmed balances', async () => {
    const departureId = fixture.departureId;
    const pending = await create(departureId);
    const confirmed = await create(departureId);
    expect(
      (await post('/bookings/' + confirmed.id + '/confirm', {})).status,
    ).toBe(201);

    expect((await readiness(departureId)).status).toBe(409);
    now = new Date('2030-01-11T15:00:00.000Z');
    await startGathering(departureId);
    expect(
      (
        await readiness(departureId, {
          'x-test-operations-only': '1',
          'x-test-view-only': '1',
        })
      ).status,
    ).toBe(403);

    const blocked = await readiness(departureId);
    expect(blocked.status).toBe(200);
    expect(await blocked.json()).toMatchObject({
      departureId,
      ready: false,
      blockers: [
        {
          type: 'active_hold',
          bookingId: pending.id,
          bookingCode: pending.code,
          sourceDepartureId: departureId,
          holdExpiresAt: '2030-01-11T16:59:00.000Z',
        },
      ],
      unmarkedPassengers: 4,
    });

    const blockedConfirmation = await post(
      '/departure-operations/' + departureId + '/confirm',
      {
        manifestRevision: '0'.repeat(64),
        confirmedAbsentCount: 0,
      },
    );
    expect(blockedConfirmation.status).toBe(409);
    expect(await blockedConfirmation.json()).toMatchObject({
      message: 'DEPARTURE_CONFIRMATION_BLOCKED',
    });

    now = new Date('2030-01-11T16:59:00.000Z');
    const available = await readiness(departureId);
    expect(available.status).toBe(200);
    expect(await available.json()).toMatchObject({
      ready: true,
      blockers: [],
      unmarkedPassengers: 4,
    });
    expect(
      await (await fetch(base + '/departure-operations/' + departureId)).json(),
    ).toMatchObject({ operationStatus: 'gathering' });
    expect(
      await fixture.postgres.query(
        'SELECT status FROM bookings WHERE id = $1',
        [pending.id],
      ),
    ).toEqual([{ status: 'pending' }]);
  });

  it('shows cancellation and move requests separately and allows only booking staff to resolve them', async () => {
    const source = await fixture.departure(16);
    const target = await fixture.departure();
    const owner = { 'x-test-actor': 'customer-owner' };
    const first = await create(source, {
      customerUserId: owner['x-test-actor'],
    });
    const second = await create(source, {
      customerUserId: owner['x-test-actor'],
    });
    const third = await create(source, {
      customerUserId: owner['x-test-actor'],
    });

    for (const booking of [first, second, third]) {
      expect(
        (await post('/bookings/' + booking.id + '/confirm', {})).status,
      ).toBe(201);
    }

    for (const booking of [first, third]) {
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
      ).toBe(201);
    }

    expect(
      (
        await post(
          '/account/bookings/' + second.id + '/departure-change-request',
          {
            departureId: target,
            expectedDepartureDate: '2030-01-12',
            expectedTotalVnd: 15800000,
            expectedPriceDifferenceVnd: 0,
          },
          owner,
        )
      ).status,
    ).toBe(201);

    await startGathering(source);
    await startGathering(target);
    const sourceResult = (await (
      await readiness(source)
    ).json()) as DepartureReadiness;
    const targetResult = (await (
      await readiness(target)
    ).json()) as DepartureReadiness;

    expect(sourceResult.ready).toBe(false);
    expect(sourceResult.blockers).toMatchObject([
      {
        type: 'cancellation',
        bookingId: first.id,
        bookingCode: first.code,
        sourceDepartureId: source,
        requestId: expect.any(String),
      },
      {
        type: 'cancellation',
        bookingId: third.id,
        bookingCode: third.code,
        sourceDepartureId: source,
        requestId: expect.any(String),
      },
      {
        type: 'outgoing_change',
        bookingId: second.id,
        bookingCode: second.code,
        sourceDepartureId: source,
        proposedDepartureId: target,
        requestId: expect.any(String),
      },
    ]);
    const [cancellation, expiresAtMidnight, move] = sourceResult.blockers;
    expect(targetResult.ready).toBe(false);
    expect(targetResult.blockers).toEqual([
      { ...move, type: 'incoming_change' },
    ]);

    const decision = {
      decision: 'rejected',
      reason: 'Reviewed with the customer',
    };
    const cancelPath =
      '/bookings/' +
      first.id +
      '/cancellation-requests/' +
      cancellation.requestId +
      '/resolve';
    expect(
      (await post(cancelPath, decision, { 'x-test-operations-only': '1' }))
        .status,
    ).toBe(403);
    expect((await post(cancelPath, decision)).status).toBe(201);
    expect(await (await readiness(source)).json()).toMatchObject({
      ready: false,
      blockers: [expiresAtMidnight, move],
    });

    const movePath =
      '/bookings/' +
      second.id +
      '/departure-change-requests/' +
      move.requestId +
      '/resolve';
    expect(
      (await post(movePath, decision, { 'x-test-operations-only': '1' }))
        .status,
    ).toBe(403);
    expect((await post(movePath, decision)).status).toBe(201);
    expect(await (await readiness(target)).json()).toMatchObject({
      ready: true,
      blockers: [],
    });
    expect(await (await readiness(source)).json()).toMatchObject({
      ready: false,
      blockers: [expiresAtMidnight],
    });

    now = new Date('2030-01-11T17:00:00.000Z');
    expect(await (await readiness(source)).json()).toMatchObject({
      ready: true,
      blockers: [],
      unmarkedPassengers: 12,
    });
    expect(
      await fixture.postgres.query(
        'SELECT status FROM booking_customer_requests WHERE id = $1',
        [expiresAtMidnight.requestId],
      ),
    ).toEqual([{ status: 'pending' }]);
  });
});

import { of } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { DepartureEntity } from '@common/entities/departure.entity';
import type {
  Booking,
  DepartureOperationHistoryResponse,
} from '@common/interfaces/grpc/booking/v1/booking';

import { DeparturesController } from '@bff/booking/controllers/departures.controller';
import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import { DepartureOperationsController } from '@bff/booking/controllers/departure-operations.controller';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';

import { MeetingPointsController } from '@bff/booking/controllers/meeting-points.controller';
import { DepartureController } from '@booking/departure/controllers/departure.controller';
import { DepartureRepository } from '@booking/departure/repositories/departure.repository';
import { DepartureService } from '@booking/departure/services/departure.service';
import { MeetingPointController } from '@booking/catalog/controllers/meeting-point.controller';
import { MeetingPointRepository } from '@booking/catalog/repositories/meeting-point.repository';
import { MeetingPointService } from '@booking/catalog/services/meeting-point.service';
import { bookingCreateMigrations } from '@booking/test/booking-migrations';
import { DepartureOperationsRpcController } from '@booking/departure-operations/controllers/departure-operations.controller';
import { DepartureOperationsRepository } from '@booking/departure-operations/repositories/departure-operations.repository';
import { DepartureOperatorRepository } from '@booking/departure-operations/repositories/departure-operator.repository';
import { DepartureOperationsService } from '@booking/departure-operations/services/departure-operations.service';

describePostgres('departure meeting over BFF HTTP and Booking gRPC', () => {
  const pointMigration = bookingCreateMigrations.findIndex(
    (migration) => migration.name === 'DepartureMeetingPoint1796256000082',
  );
  const fixture = bookingFixture({
    migrations: bookingCreateMigrations.slice(0, pointMigration),
    entities: [DepartureEntity],
  });
  let legacyDeparture: string;
  const owner = 'booking-owner';
  const firstMeeting = {
    date: '2030-01-11',
    time: '22:00',
    locationName: 'Central station',
    address: '1 Station Square',
    mapsUrl: 'https://maps.app.goo.gl/station',
    contactPhone: '+84 901 234 567',
    notes: 'Wait next to the entrance',
  };
  let base: string;

  beforeAll(async () => {
    await fixture.initialize();
    legacyDeparture = await fixture.departure();
    await fixture.postgres.query(
      'UPDATE departures SET meeting_details = $2, meeting_revision = 1 WHERE id = $1',
      [legacyDeparture, firstMeeting],
    );

    for (const Migration of bookingCreateMigrations.slice(pointMigration)) {
      fixture.postgres.migrations.push(new Migration());
    }

    await fixture.postgres.runMigrations();

    base = await fixture.start({
      now: () => new Date('2029-12-01T17:30:00Z'),
      rpc: {
        controllers: [
          DepartureOperationsRpcController,
          MeetingPointController,
          DepartureController,
        ],
        providers: [
          DepartureRepository,
          DepartureService,
          MeetingPointRepository,
          MeetingPointService,
          DepartureOperationsRepository,
          DepartureOperatorRepository,
          DepartureOperationsService,
        ],
      },
      http: {
        controllers: [
          DeparturesController,
          DepartureOperationsController,
          CustomerBookingsController,
          MeetingPointsController,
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
              'UI:dashboard/bookings',
              'booking.create',
              'booking.get_all',
              'booking.change_departure',
              'UI:dashboard/departures',
              'departure.delete',
              'UI:dashboard/departure-operations',
              'departure_operation.get_all',
              ...(request.get('x-test-no-detail')
                ? []
                : ['departure_operation.get_detail']),
              ...(request.get('x-test-catalog')
                ? [
                    'UI:dashboard/catalogs',
                    'meeting_point.get_all',
                    'meeting_point.create',
                    'meeting_point.update',
                    'meeting_point.delete',
                  ]
                : []),
              ...(request.get('x-test-read-only')
                ? []
                : ['departure_operation.update']),
            ],
    });
  }, 20_000);

  afterAll(fixture.close, 20_000);

  function update(id: string, body: object = firstMeeting, readonly = false) {
    return fetch(base + '/departure-operations/' + id + '/meeting?locale=en', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...(readonly ? { 'x-test-read-only': '1' } : {}),
      },
      body: JSON.stringify(body),
    });
  }

  it('keeps a legacy departure meeting independent without creating catalog entries', async () => {
    const operation = await fetch(
      base + '/departure-operations/' + legacyDeparture,
    );

    expect(await operation.json()).toMatchObject({
      meeting: firstMeeting,
      meetingPointSource: null,
      meetingRevision: 1,
    });
    expect(await (await catalog('GET')).json()).toEqual({ items: [] });
  });

  it('updates a single departure and its history for authorized staff', async () => {
    const id = fixture.departureId;
    const other = await fixture.departure();

    expect((await update(id, firstMeeting, true)).status).toBe(403);
    expect(
      (await update(id, { ...firstMeeting, date: '2030-01-10' })).status,
    ).toBe(400);
    expect((await update(id, { ...firstMeeting, time: '24:00' })).status).toBe(
      400,
    );
    expect((await update(id, { ...firstMeeting, time: '0805' })).status).toBe(
      400,
    );
    expect(
      (await update(id, { ...firstMeeting, contactPhone: '+( )-' })).status,
    ).toBe(400);
    expect(
      (
        await update(id, {
          ...firstMeeting,
          mapsUrl: 'https://example.com/maps',
        })
      ).status,
    ).toBe(400);

    const changed = await update(id);

    expect(changed.status).toBe(200);
    expect(await changed.json()).toMatchObject({
      id,
      meeting: firstMeeting,
      meetingRevision: 1,
    });

    const missing = await fetch(
      base + '/departure-operations?missingMeeting=true',
    );
    expect(await missing.json()).toMatchObject({
      total: 1,
      items: [{ id: other }],
    });

    const second = { ...firstMeeting, date: '2030-01-12', time: '00:15' };
    expect((await update(id, second)).status).toBe(200);
    expect(await (await update(id, second)).json()).toMatchObject({
      meetingRevision: 2,
    });

    const history = await fetch(
      base + '/departure-operations/' + id + '/history',
    );
    const { items } =
      (await history.json()) as DepartureOperationHistoryResponse;
    expect(items).toHaveLength(2);
    expect(items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: 'meeting_updated',
          actorUserId: 'booking-staff',
          occurredAt: '2029-12-01T17:30:00.000Z',
          detailsJson: expect.any(String),
        }),
      ]),
    );
    expect(
      items.map(({ detailsJson }: { detailsJson: string }) =>
        JSON.parse(detailsJson),
      ),
    ).toContainEqual({ previous: firstMeeting, next: second });
  });

  const point = {
    nameVi: 'Bến xe Miền Đông',
    nameEn: 'Eastern Coach Station',
    address: '292 Đinh Bộ Lĩnh, TP.HCM',
    directionsVi: 'Cổng chính',
    directionsEn: 'Main entrance',
    mapsUrl: firstMeeting.mapsUrl,
  };

  function catalog(method: string, body?: object, path = '') {
    return fetch(base + '/meeting-points' + path, {
      method,
      headers: { 'Content-Type': 'application/json', 'x-test-catalog': '1' },
      body: JSON.stringify(body),
    });
  }

  it('offers only active meeting points to operation editors without granting catalog access', async () => {
    const url = base + '/meeting-points';
    const active = { ...point, active: true };

    expect((await fetch(url)).status).toBe(403);
    expect(
      (
        await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(active),
        })
      ).status,
    ).toBe(403);
    expect(
      (await fetch(url + '/options', { headers: { 'x-test-read-only': '1' } }))
        .status,
    ).toBe(403);
    expect(
      (await catalog('POST', { ...point, nameVi: 'Bến cũ', active: false }))
        .status,
    ).toBe(201);

    const created = await catalog('POST', active);

    expect(created.status).toBe(201);

    const { id } = (await created.json()) as { id: string };

    expect(await (await fetch(url + '/options')).json()).toEqual({
      items: [{ ...point, id }],
    });
  });

  it('keeps each departure independent from its original point and protects even a customized link', async () => {
    const first = await fixture.departure();
    const second = await fixture.departure();
    const original = {
      ...point,
      address: '1 Tân Sơn Nhất, TP.HCM',
      active: true,
    };
    const created = await catalog('POST', original);
    const { id } = (await created.json()) as { id: string };
    const schedule = {
      date: firstMeeting.date,
      time: '17:00',
      contactPhone: '0901234567',
      notes: 'Wait for coach',
    };
    const later = {
      ...schedule,
      time: '18:00',
      contactPhone: '0902222222',
      notes: 'Bring ID',
    };
    const location = {
      locationName: original.nameVi,
      locationNameEn: original.nameEn,
      directionsVi: original.directionsVi,
      directionsEn: original.directionsEn,
      mapsUrl: original.mapsUrl,
      address: original.address,
    };
    const read = async (departure: string) =>
      (await fetch(base + '/departure-operations/' + departure)).json();

    const selected = await update(first, { ...schedule, meetingPointId: id });

    expect(await selected.json()).toMatchObject({
      meeting: { ...location, ...schedule },
    });
    expect(
      (await update(second, { ...later, meetingPointId: id })).status,
    ).toBe(200);
    expect(await read(first)).toMatchObject({
      meeting: { ...location, ...schedule },
      meetingPointSource: { id, ...original },
    });

    const custom = { ...schedule, ...location, address: 'Cổng A' };

    expect(
      (await update(first, { ...custom, meetingPointId: id })).status,
    ).toBe(200);
    expect(await (await catalog('GET')).json()).toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({ id, ...original }),
      ]),
    });
    expect(
      (
        await catalog(
          'PUT',
          { ...original, address: 'Cổng B', active: false },
          '/' + id,
        )
      ).status,
    ).toBe(200);

    expect(await read(first)).toMatchObject({
      meeting: custom,
      meetingPointSource: { id, ...original },
    });
    expect(await read(second)).toMatchObject({
      meeting: { ...location, ...later },
      meetingPointSource: { id, ...original },
    });

    expect((await update(second, firstMeeting)).status).toBe(200);
    expect(await read(second)).toMatchObject({
      meeting: firstMeeting,
      meetingPointSource: null,
    });

    const rejected = await update(second, { ...schedule, meetingPointId: id });

    expect(rejected.status).toBe(409);
    expect(await rejected.text()).toContain('MEETING_POINT_INACTIVE');
    expect(await read(second)).toMatchObject({
      meeting: firstMeeting,
      meetingPointSource: null,
    });

    const blocked = await catalog('DELETE', undefined, '/' + id);

    expect(blocked.status).toBe(409);
    expect(await blocked.text()).toContain('MEETING_POINT_IN_USE');
    expect((await update(first, firstMeeting)).status).toBe(200);
    expect((await catalog('DELETE', undefined, '/' + id)).status).toBe(200);
  });

  it('counts customized links and only shows upcoming and previous departures to viewers with detail access', async () => {
    const past = await fixture.departure(10, '2029-11-30');
    const later = await fixture.departure(10, '2030-01-12');
    const soon = await fixture.departure(10, '2029-12-04');
    const created = await catalog('POST', {
      ...point,
      nameVi: 'Ga Sài Gòn',
      active: true,
    });
    const { id } = (await created.json()) as { id: string };
    const path = '/' + id + '/usage?locale=en';

    for (const [departure, date] of [
      [past, '2029-11-30'],
      [later, '2030-01-12'],
      [soon, '2029-12-04'],
    ]) {
      expect(
        (
          await update(departure, {
            date,
            time: '08:00',
            meetingPointId: id,
            address: 'Gate 2',
          })
        ).status,
      ).toBe(200);
    }

    expect(await (await catalog('GET')).json()).toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({ id, usageCount: 3 }),
      ]),
    });
    expect((await fetch(base + '/meeting-points' + path)).status).toBe(403);
    const restricted = await fetch(base + '/meeting-points' + path, {
      headers: { 'x-test-catalog': '1', 'x-test-no-detail': '1' },
    });

    expect(await restricted.json()).toEqual({ total: 3, items: [] });
    expect(await (await catalog('GET', undefined, path)).json()).toMatchObject({
      total: 3,
      items: [
        {
          id: soon,
          departureDate: '2029-12-04',
          code: expect.stringMatching(/^KH-/),
          title: expect.any(String),
        },
        { id: later },
        { id: past },
      ],
    });
    expect((await update(later, firstMeeting)).status).toBe(200);
    expect(await (await catalog('GET', undefined, path)).json()).toMatchObject({
      total: 2,
      items: [{ id: soon }, { id: past }],
    });
  });

  it('releases linked points when their last departures are deleted', async () => {
    const departure = await fixture.departure();
    const created = await catalog('POST', {
      ...point,
      address: 'Gate 9',
      active: true,
    });
    const { id } = (await created.json()) as { id: string };

    expect(
      (await update(departure, { ...firstMeeting, meetingPointId: id })).status,
    ).toBe(200);

    const removed = await fetch(base + '/departures/bulk-delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: [departure] }),
    });

    expect(await removed.json()).toEqual({ deleted: 1 });
    expect(
      await (
        await catalog('GET', undefined, '/' + id + '/usage?locale=vi')
      ).json(),
    ).toEqual({ total: 0, items: [] });
    expect((await catalog('DELETE', undefined, '/' + id)).status).toBe(200);
  });

  it('refreshes a single linked meeting on explicit reapply and rejects inactive points and departed trips', async () => {
    const first = await fixture.departure();
    const second = await fixture.departure();
    const original = { ...point, active: true, address: 'Terminal 1' };
    const created = await catalog('POST', original);
    const { id } = (await created.json()) as { id: string };
    const schedule = {
      date: firstMeeting.date,
      time: '21:00',
      contactPhone: '0901234567',
      notes: 'Bring ID',
    };
    const selection = { ...schedule, meetingPointId: id };
    const reapply = { ...selection, reapplyMeetingPoint: true };
    const latest = {
      ...original,
      address: 'Terminal 2',
      directionsEn: 'Gate 3',
    };
    const read = async (departure: string) =>
      (await fetch(base + '/departure-operations/' + departure)).json();

    expect(
      (await update(first, { ...selection, address: 'Terminal 1A' })).status,
    ).toBe(200);
    expect((await update(second, selection)).status).toBe(200);
    expect((await catalog('PUT', latest, '/' + id)).status).toBe(200);
    expect(await read(first)).toMatchObject({
      meeting: { ...schedule, address: 'Terminal 1A' },
      meetingPointSource: { id, ...original },
      meetingPointCurrent: { id, ...latest },
    });

    expect((await update(first, reapply)).status).toBe(200);
    expect(await read(first)).toMatchObject({
      meeting: { ...schedule, address: 'Terminal 2', directionsEn: 'Gate 3' },
      meetingPointSource: { id, ...latest },
      meetingRevision: 2,
    });
    expect(await read(second)).toMatchObject({
      meeting: { ...schedule, address: 'Terminal 1' },
      meetingPointSource: { id, ...original },
    });
    const history = await fetch(
      base + '/departure-operations/' + first + '/history',
    );
    const { items } =
      (await history.json()) as DepartureOperationHistoryResponse;

    expect(
      items.map(({ detailsJson }) => JSON.parse(detailsJson)),
    ).toContainEqual(
      expect.objectContaining({
        previous: expect.objectContaining({ address: 'Terminal 1A' }),
        next: expect.objectContaining({ address: 'Terminal 2' }),
      }),
    );

    expect(
      (await catalog('PUT', { ...latest, active: false }, '/' + id)).status,
    ).toBe(200);
    expect(await read(second)).toMatchObject({
      meetingPointCurrent: { id, active: false },
    });
    const rejected = await update(second, reapply);

    expect(rejected.status).toBe(409);
    expect(await rejected.text()).toContain('MEETING_POINT_INACTIVE');
    expect(
      (await update(second, { ...selection, notes: 'New note' })).status,
    ).toBe(200);
    expect(await read(second)).toMatchObject({
      meeting: { address: 'Terminal 1', notes: 'New note' },
      meetingPointSource: { id, ...original },
    });
    expect((await catalog('PUT', latest, '/' + id)).status).toBe(200);
    expect((await update(await fixture.departure(), selection)).status).toBe(
      200,
    );

    await fixture.postgres.query(
      "UPDATE departures SET operation_status = 'departed', status = 'closed' WHERE id = $1",
      [second],
    );

    expect((await update(second, reapply)).status).toBe(409);
    expect(await read(second)).toMatchObject({
      meeting: { address: 'Terminal 1' },
    });
  });

  it('reads the current departure meeting for staff and the owner', async () => {
    const departureId = await fixture.departure();
    const created = await fixture.create({
      ...fixture.body,
      departureId,
      customerUserId: owner,
    });
    expect(created.status).toBe(201);

    const { id } = (await created.json()) as Booking;
    const bookingPath = base + '/account/bookings/' + id;
    const ownerHeaders = { 'x-test-actor': owner };
    const missing = await fetch(bookingPath, { headers: ownerHeaders });

    expect(missing.status).toBe(200);
    expect(await missing.json()).toMatchObject({ meeting: null });
    const meeting = { ...firstMeeting, time: '08:05' };

    expect((await update(departureId, meeting)).status).toBe(200);

    const [staff, customer, other] = await Promise.all([
      fetch(base + '/bookings/' + id),
      fetch(bookingPath, { headers: ownerHeaders }),
      fetch(bookingPath, { headers: { 'x-test-actor': 'another-customer' } }),
    ]);

    expect(staff.status).toBe(200);
    expect(customer.status).toBe(200);
    expect(await staff.json()).toMatchObject({ meeting });
    expect(await customer.json()).toMatchObject({ meeting });
    expect(other.status).toBe(404);

    const targetId = await fixture.departure();
    const targetMeeting = {
      ...firstMeeting,
      locationName: 'Museum',
      address: '2 Park Street',
    };
    expect((await update(targetId, targetMeeting)).status).toBe(200);

    const changed = await fetch(
      base + '/bookings/' + id + '/change-departure',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ departureId: targetId }),
      },
    );

    expect(changed.status).toBe(201);
    expect(await changed.json()).toMatchObject({
      departureId: targetId,
      meeting: targetMeeting,
    });
    expect(
      await (await fetch(bookingPath, { headers: ownerHeaders })).json(),
    ).toMatchObject({
      meeting: targetMeeting,
    });
  });

  it('preserves state and history when the system audit cannot be queued', async () => {
    const id = await fixture.departure();
    expect((await update(id)).status).toBe(200);

    const [{ event }] = await fixture.postgres.query(
      "SELECT event FROM audit_outbox WHERE event->'target'->>'id' = $1 AND event->>'action' = 'departure.meeting'",
      [id],
    );

    expect(event).toMatchObject({
      action: 'departure.meeting',
      actor: { type: 'staff', userId: 'booking-staff' },
      occurredAt: '2029-12-01T17:30:00.000Z',
      changes: {
        details: {
          fields: expect.arrayContaining([
            { name: 'meetingAt', after: '2030-01-11T15:00:00.000Z' },
            { name: 'contactPhone' },
          ]),
        },
      },
    });
    expect(JSON.stringify(event)).not.toContain(firstMeeting.contactPhone);

    await fixture.postgres.query(
      "ALTER TABLE audit_outbox ADD CONSTRAINT deny_meeting_audit CHECK (event->>'action' <> 'departure.meeting') NOT VALID",
    );

    try {
      expect(
        (await update(id, { ...firstMeeting, time: '16:00' })).status,
      ).toBe(500);
    } finally {
      await fixture.postgres.query(
        'ALTER TABLE audit_outbox DROP CONSTRAINT deny_meeting_audit',
      );
    }

    const path = base + '/departure-operations/' + id;
    expect(await (await fetch(path)).json()).toMatchObject({
      meeting: firstMeeting,
      meetingRevision: 1,
    });
    const history = await fetch(path + '/history');
    const { items } =
      (await history.json()) as DepartureOperationHistoryResponse;
    expect(items).toHaveLength(1);
  });

  it('blocks meeting changes for a departure that has left', async () => {
    const id = await fixture.departure();
    await fixture.postgres.query(
      "UPDATE departures SET operation_status = 'departed', status = 'closed' WHERE id = $1",
      [id],
    );

    expect((await update(id)).status).toBe(409);
    const history = await fetch(
      base + '/departure-operations/' + id + '/history',
    );
    expect(await history.json()).toEqual({ items: [] });
  });
});

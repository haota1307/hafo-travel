import { of } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import type {
  Booking,
  DepartureOperationHistoryResponse,
} from '@common/interfaces/grpc/booking/v1/booking';

import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import { DepartureOperationsController } from '@bff/booking/controllers/departure-operations.controller';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';

import { DepartureOperationsRpcController } from '@booking/departure-operations/controllers/departure-operations.controller';
import { DepartureOperationsRepository } from '@booking/departure-operations/repositories/departure-operations.repository';
import { DepartureOperatorRepository } from '@booking/departure-operations/repositories/departure-operator.repository';
import { DepartureOperationsService } from '@booking/departure-operations/services/departure-operations.service';

describePostgres('departure meeting over BFF HTTP and Booking gRPC', () => {
  const fixture = bookingFixture();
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

    base = await fixture.start({
      now: () => new Date('2029-12-01T17:30:00Z'),
      rpc: {
        controllers: [DepartureOperationsRpcController],
        providers: [
          DepartureOperationsRepository,
          DepartureOperatorRepository,
          DepartureOperationsService,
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
              'UI:dashboard/departure-operations',
              'departure_operation.get_all',
              'departure_operation.get_detail',
              ...(request.get('x-test-read-only')
                ? []
                : ['departure_operation.update']),
            ],
    });
  }, 20_000);

  afterAll(fixture.close, 20_000);

  function update(id: string, body = firstMeeting, readonly = false) {
    return fetch(base + '/departure-operations/' + id + '/meeting?locale=en', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...(readonly ? { 'x-test-read-only': '1' } : {}),
      },
      body: JSON.stringify(body),
    });
  }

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
    expect((await update(departureId)).status).toBe(200);

    const [staff, customer, other] = await Promise.all([
      fetch(base + '/bookings/' + id),
      fetch(bookingPath, { headers: ownerHeaders }),
      fetch(bookingPath, { headers: { 'x-test-actor': 'another-customer' } }),
    ]);

    expect(staff.status).toBe(200);
    expect(customer.status).toBe(200);
    expect(await staff.json()).toMatchObject({ meeting: firstMeeting });
    expect(await customer.json()).toMatchObject({ meeting: firstMeeting });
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

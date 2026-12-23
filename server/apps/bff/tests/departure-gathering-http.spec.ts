import { of } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import type {
  Booking,
  CustomerBookingDepartureChangeOptions,
  CustomerBookingDetail,
  DepartureOperationHistoryResponse,
} from '@common/interfaces/grpc/booking/v1/booking';

import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import { DepartureOperationsController } from '@bff/booking/controllers/departure-operations.controller';
import { DeparturesController } from '@bff/booking/controllers/departures.controller';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';

import { DepartureOperationsRpcController } from '@booking/departure-operations/controllers/departure-operations.controller';
import { DepartureOperatorRepository } from '@booking/departure-operations/repositories/departure-operator.repository';
import { DepartureOperationsRepository } from '@booking/departure-operations/repositories/departure-operations.repository';
import { DepartureOperationsService } from '@booking/departure-operations/services/departure-operations.service';
import { DepartureController } from '@booking/departure/controllers/departure.controller';
import { DepartureRepository } from '@booking/departure/repositories/departure.repository';
import { DepartureService } from '@booking/departure/services/departure.service';

describePostgres('start gathering over BFF HTTP and Booking gRPC', () => {
  const fixture = bookingFixture();
  const meeting = {
    date: '2030-01-11',
    time: '22:00',
    locationName: 'Central station',
    address: '1 Station Square',
    contactPhone: '+84 901 234 567',
  };
  let now: Date;
  let base: string;

  beforeAll(async () => {
    await fixture.initialize();

    base = await fixture.start({
      now: () => now,
      rpc: {
        controllers: [DepartureOperationsRpcController, DepartureController],
        providers: [
          DepartureOperationsRepository,
          DepartureOperatorRepository,
          DepartureOperationsService,
          DepartureRepository,
          DepartureService,
        ],
      },
      http: {
        controllers: [
          DepartureOperationsController,
          DeparturesController,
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
              'booking.confirm',
              'UI:dashboard/departures',
              'departure.get_all',
              'UI:dashboard/departure-operations',
              'departure_operation.get_all',
              'departure_operation.get_detail',
              ...(request.get('x-test-update-meeting')
                ? ['departure_operation.update']
                : ['departure_operation.attendance']),
            ],
    });
  }, 20_000);

  beforeEach(() => {
    now = new Date('2030-01-10T16:59:59Z');
  });

  afterAll(fixture.close, 20_000);

  function setMeeting(id: string) {
    return fetch(base + '/departure-operations/' + id + '/meeting', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-test-update-meeting': '1',
      },
      body: JSON.stringify(meeting),
    });
  }

  function startGathering(id: string, headers?: Record<string, string>) {
    return fetch(base + '/departure-operations/' + id + '/start-gathering', {
      method: 'POST',
      headers,
    });
  }

  it('starts once on the meeting day in Vietnam with attendance permission and records the action', async () => {
    const id = fixture.departureId;
    expect((await startGathering(id)).status).toBe(409);
    expect((await setMeeting(id)).status).toBe(200);

    const detail = base + '/departure-operations/' + id;
    expect(await (await fetch(detail)).json()).toMatchObject({
      operationStatus: 'preparing',
      canStartGathering: false,
    });
    expect((await startGathering(id)).status).toBe(409);

    now = new Date('2030-01-10T17:00:00Z');
    expect(await (await fetch(detail)).json()).toMatchObject({
      canStartGathering: true,
    });
    expect(
      (await startGathering(id, { 'x-test-update-meeting': '1' })).status,
    ).toBe(403);

    const attempts = await Promise.all([
      startGathering(id, { 'x-test-process': 'gathering-test' }),
      startGathering(id, { 'x-test-process': 'gathering-test' }),
    ]);
    expect(attempts.map(({ status }) => status).sort()).toEqual([204, 409]);
    expect(await (await fetch(detail)).json()).toMatchObject({
      operationStatus: 'gathering',
      operationRevision: 1,
      canStartGathering: false,
    });
    expect(await (await fetch(base + '/departures')).json()).toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({
          id,
          status: 'open',
          operationStatus: 'gathering',
        }),
      ]),
    });

    const { items } = (await (
      await fetch(detail + '/history')
    ).json()) as DepartureOperationHistoryResponse;
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      action: 'gathering_started',
      actorUserId: 'booking-staff',
      occurredAt: '2030-01-10T17:00:00.000Z',
    });
    expect(JSON.parse(items[0].detailsJson)).toEqual({
      previous: 'preparing',
      next: 'gathering',
    });
    const [{ event }] = await fixture.postgres.query(
      "SELECT event FROM audit_outbox WHERE event->'target'->>'id' = $1 AND event->>'action' = 'departure.start_gathering'",
      [id],
    );
    expect(event).toMatchObject({
      action: 'departure.start_gathering',
      actor: { type: 'staff', userId: 'booking-staff' },
      occurredAt: '2030-01-10T17:00:00.000Z',
      processId: 'gathering-test',
      changes: {
        details: {
          fields: [
            {
              name: 'operationStatus',
              before: 'preparing',
              after: 'gathering',
            },
          ],
        },
      },
    });
    expect(JSON.stringify(event)).not.toContain(meeting.contactPhone);
  });

  it('stops customer passenger edits and new requests while allowing contact edits and same-day sales', async () => {
    const departureId = await fixture.departure(20);
    const targetId = await fixture.departure(20);
    const created = await fixture.create({
      ...fixture.body,
      departureId,
      customerUserId: 'booking-owner',
      passengers: [{ name: 'Existing guest', ageGroup: 'adult' }],
    });
    expect(created.status).toBe(201);

    const { id, passengers } = (await created.json()) as Booking;
    const reference = base + '/bookings/' + id;
    const confirmed = await fetch(reference + '/confirm', { method: 'POST' });
    expect(confirmed.status).toBe(201);
    expect((await setMeeting(departureId)).status).toBe(200);
    expect((await setMeeting(targetId)).status).toBe(200);

    now = new Date('2030-01-11T15:00:00Z');
    const customerPath = base + '/account/bookings/' + id;
    const owner = { 'x-test-actor': 'booking-owner' };
    const detail = () => fetch(customerPath, { headers: owner });
    const options = () =>
      fetch(customerPath + '/departure-change-options', { headers: owner });
    const edit = (method: string, path: string, body: unknown) =>
      fetch(customerPath + path, {
        method,
        headers: { ...owner, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

    expect((await startGathering(targetId)).status).toBe(204);
    expect(await (await detail()).json()).toMatchObject({
      canEditDetails: true,
      canEditPassengers: true,
      canRequestCancellation: true,
      canRequestDepartureChange: true,
    });
    const { items: eligible } = (await (
      await options()
    ).json()) as CustomerBookingDepartureChangeOptions;
    const proposal = eligible.find(
      ({ departureId }) => departureId === targetId,
    );

    if (!proposal) {
      throw new Error(
        'The gathering departure is missing from the available options',
      );
    }

    const change = {
      departureId: targetId,
      expectedDepartureDate: proposal.departureDate,
      expectedTotalVnd: proposal.totalVnd,
      expectedPriceDifferenceVnd: proposal.priceDifferenceVnd,
    };
    const requested = await edit('POST', '/departure-change-request', change);
    expect(requested.status).toBe(201);

    const { customerRequest } =
      (await requested.json()) as CustomerBookingDetail;

    if (customerRequest?.status !== 'pending') {
      throw new Error(
        'Expected a pending change request for the gathering target',
      );
    }

    expect(
      (await edit('POST', '/requests/' + customerRequest.id + '/withdraw', {}))
        .status,
    ).toBe(201);

    expect((await startGathering(departureId)).status).toBe(204);
    expect(await (await detail()).json()).toMatchObject({
      canEditDetails: true,
      canEditPassengers: false,
      canRequestCancellation: false,
      canRequestDepartureChange: false,
    });
    expect(await (await options()).json()).toEqual({ items: [] });
    expect(
      (
        await edit('PATCH', '/passengers', {
          passengers: [{ ...passengers[0], name: 'New guest name' }],
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await edit('POST', '/cancellation-request', {
          reason: 'customer_requested',
        })
      ).status,
    ).toBe(409);
    expect(
      (await edit('POST', '/departure-change-request', change)).status,
    ).toBe(409);
    expect(
      (
        await edit('PATCH', '/contact', {
          name: 'Updated contact',
          email: 'updated@example.com',
          phoneNumber: '0901234567',
        })
      ).status,
    ).toBe(200);
    const afterEdits = (await (await detail()).json()) as CustomerBookingDetail;
    expect(afterEdits).toMatchObject({
      name: 'Updated contact',
      passengers: [{ id: passengers[0].id, name: 'Existing guest' }],
    });
    expect(afterEdits.customerRequest).toMatchObject({
      id: customerRequest.id,
      status: 'withdrawn',
    });

    now = new Date('2030-01-11T17:00:00Z');
    expect(await (await detail()).json()).toMatchObject({
      canEditDetails: false,
    });

    const walkIn = await fixture.create({ ...fixture.body, departureId });
    expect(walkIn.status).toBe(201);
    const walkInBooking = (await walkIn.json()) as Booking;
    expect(walkInBooking).toMatchObject({ status: 'confirmed' });
    const manifest = await fetch(
      base + '/departure-operations/' + departureId + '/manifest',
    );
    expect(await manifest.json()).toMatchObject({
      groups: expect.arrayContaining([
        expect.objectContaining({ bookingId: id }),
        expect.objectContaining({ bookingId: walkInBooking.id }),
      ]),
    });
  });
});

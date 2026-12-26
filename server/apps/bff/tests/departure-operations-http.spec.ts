import { randomUUID } from 'node:crypto';

import { of } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';

import type {
  Booking,
  DepartureOperationHistoryResponse,
  DepartureOperationListResponse,
} from '@common/interfaces/grpc/booking/v1/booking';

import { DepartureOperationsController } from '@bff/booking/controllers/departure-operations.controller';
import { DeparturesController } from '@bff/booking/controllers/departures.controller';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';

import { DepartureOperationsRpcController } from '@booking/departure-operations/controllers/departure-operations.controller';
import { DepartureOperationsRepository } from '@booking/departure-operations/repositories/departure-operations.repository';
import { DepartureOperatorRepository } from '@booking/departure-operations/repositories/departure-operator.repository';
import { DepartureOperationsService } from '@booking/departure-operations/services/departure-operations.service';
import { DepartureController } from '@booking/departure/controllers/departure.controller';
import { DepartureRepository } from '@booking/departure/repositories/departure.repository';
import { DepartureService } from '@booking/departure/services/departure.service';

describePostgres('departure operations over BFF HTTP and Booking gRPC', () => {
  const fixture = bookingFixture();
  let base: string;
  const operators = [
    { userId: 'operator-an', name: 'Nguyễn An' },
    { userId: 'operator-binh', name: 'Trần Bình' },
  ];

  beforeAll(async () => {
    await fixture.initialize();
    base = await fixture.start({
      now: () => new Date('2029-12-01T17:30:00Z'),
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
        controllers: [DepartureOperationsController, DeparturesController],
        providers: [
          {
            provide: GRPC_SERVICES.IDENTITY_SERVICE,
            useValue: {
              getService: () => ({
                listDepartureOperators: ({ userId }: { userId?: string }) =>
                  of({
                    items: operators.filter(
                      (operator) => !userId || userId === operator.userId,
                    ),
                  }),
              }),
            },
          },
        ],
      },
      permissions: (request) => [
        'UI:dashboard/bookings',
        'booking.create',
        'booking.confirm',
        'UI:dashboard/departures',
        'departure.get_all',
        ...(request.get('x-test-no-write')
          ? []
          : ['departure_operation.update']),
        ...(request.get('x-test-no-page')
          ? []
          : ['UI:dashboard/departure-operations']),
        ...(request.get('x-test-no-read')
          ? []
          : ['departure_operation.get_all']),
        ...(request.get('x-test-no-detail')
          ? []
          : ['departure_operation.get_detail']),
      ],
    });
  }, 20_000);

  afterAll(fixture.close, 20_000);

  const get = (path = '', headers: Record<string, string> = {}) =>
    fetch(`${base}/departure-operations${path}`, { headers });

  it('finds upcoming and past departures, and reads the same confirmed count on detail', async () => {
    const past = await fixture.departure(10, '2029-12-01', 0, 0, 'closed');
    const today = await fixture.departure(10, '2029-12-02');
    const next = await fixture.departure(10, '2029-12-03');
    const created = await fixture.create({
      ...fixture.body,
      departureId: next,
    });

    expect(created.status).toBe(201);

    const booking = (await created.json()) as Booking;
    const confirmed = await fetch(`${base}/bookings/${booking.id}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });

    expect(confirmed.status).toBe(201);

    const list = await get('?locale=en');

    expect(list.status).toBe(200);
    expect(await list.json()).toMatchObject({
      total: 3,
      items: [
        { id: today, operationStatus: 'preparing', confirmedSeats: 0 },
        { id: next, operationStatus: 'preparing', confirmedSeats: 4 },
        { id: fixture.departureId },
      ],
    });

    const pastList = await get(
      `?dateFrom=2029-12-01&dateTo=2029-12-01&tourId=${fixture.tourId}&operationStatus=preparing&search=KH-`,
    );

    expect(await pastList.json()).toMatchObject({
      total: 1,
      items: [{ id: past }],
    });

    const detail = await get(`/${next}?locale=en`);

    expect(detail.status).toBe(200);
    expect(await detail.json()).toMatchObject({
      id: next,
      departureDate: '2029-12-03',
      capacity: 10,
      confirmedSeats: 4,
      operationStatus: 'preparing',
      operationRevision: 0,
    });
  });

  it('keeps history scoped to the requested departure and enforces read permissions', async () => {
    const other = await fixture.departure(10, '2030-01-13');
    const latestId = randomUUID();
    const earlierId = randomUUID();

    await fixture.postgres.query(
      `INSERT INTO departure_operation_history
       (id, departure_id, occurred_at, actor_user_id, action, details)
       VALUES ($1, $2, $3, $4, $5, $6), ($7, $2, $8, NULL, $9, '{}')`,
      [
        latestId,
        other,
        '2029-12-03T02:00:00Z',
        'operations-staff',
        'assigned',
        '{"previous":null}',
        earlierId,
        '2029-12-02T02:00:00Z',
        'prepared',
      ],
    );

    const path = `/${other}/history`;
    const history = await get(path);

    expect(history.status).toBe(200);
    expect(await history.json()).toMatchObject({
      items: [
        {
          id: latestId,
          actorUserId: 'operations-staff',
          occurredAt: '2029-12-03T02:00:00.000Z',
          action: 'assigned',
          detailsJson: '{"previous": null}',
        },
        { id: earlierId, action: 'prepared' },
      ],
    });
    expect(await (await get(`/${fixture.departureId}/history`)).json()).toEqual(
      {
        items: [],
      },
    );
    expect((await get(`/${randomUUID()}/history`)).status).toBe(404);

    expect((await get('', { 'x-test-no-page': '1' })).status).toBe(403);
    expect((await get('/tours', { 'x-test-no-read': '1' })).status).toBe(403);
    expect((await get(path, { 'x-test-no-detail': '1' })).status).toBe(403);
    expect((await get(`/${other}`, { 'x-test-no-page': '1' })).status).toBe(
      403,
    );

    const schedule = await fetch(`${base}/departures/${other}`);

    expect(await schedule.json()).toMatchObject({
      id: other,
      operationStatus: 'preparing',
    });
  });

  it('validates filters and returns localized tours and explicitly included past departures', async () => {
    expect((await get('?dateFrom=2029-12-05&dateTo=2029-12-01')).status).toBe(
      400,
    );
    expect((await get('?dateTo=2029-02-30')).status).toBe(400);
    expect((await get('?operationStatus=closed')).status).toBe(400);
    expect((await get('?sortOrder=invalid')).status).toBe(400);

    expect(await (await get('/tours?locale=en')).json()).toEqual({
      items: [{ id: fixture.tourId, title: 'mountain-tour' }],
    });

    expect(
      await (await get('?search=MOUNTAIN&includePast=true')).json(),
    ).toMatchObject({
      total: 5,
      items: [
        { departureDate: '2029-12-02' },
        { departureDate: '2029-12-03' },
        { departureDate: '2030-01-12' },
        { departureDate: '2030-01-13' },
        { departureDate: '2029-12-01' },
      ],
    });

    for (const [order, dates] of [
      ['asc', ['2029-12-01', '2029-12-02']],
      ['desc', ['2030-01-13', '2030-01-12']],
    ] as const) {
      for (const [index, departureDate] of dates.entries()) {
        const response = await get(
          `?search=MOUNTAIN&includePast=true&sortOrder=${order}&limit=1&page=${index + 1}`,
        );

        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({
          total: 5,
          items: [{ departureDate }],
        });
      }
    }
  });
  it('assigns, transfers and clears one eligible operator with a record in both histories', async () => {
    const id = await fixture.departure(10, '2030-01-14');
    const assign = (operatorId: string | null | undefined, headers = {}) =>
      fetch(`${base}/departure-operations/${id}/operator`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ operatorId }),
      });
    const mine = async (userId: string) => {
      const response = await get('?mine=true', { 'x-test-actor': userId });
      const { items } =
        (await response.json()) as DepartureOperationListResponse;

      return items;
    };

    expect((await get('/operators', { 'x-test-no-write': '1' })).status).toBe(
      403,
    );
    expect(await (await get('/operators')).json()).toEqual({
      items: operators,
    });
    expect(
      (await assign('operator-an', { 'x-test-no-write': '1' })).status,
    ).toBe(403);
    expect((await assign('operator-ineligible')).status).toBe(400);
    expect((await assign(undefined)).status).toBe(400);
    expect((await assign('operator-an')).status).toBe(204);
    expect(await (await get(`/${id}`)).json()).toMatchObject({
      operatorId: 'operator-an',
      operatorName: 'Nguyễn An',
    });
    expect(await mine('operator-an')).toMatchObject([
      { id, operatorId: 'operator-an', operatorName: 'Nguyễn An' },
    ]);
    expect(await mine('operator-binh')).toEqual([]);

    expect((await assign('operator-binh')).status).toBe(204);
    expect(await mine('operator-an')).toEqual([]);
    expect(await mine('operator-binh')).toMatchObject([
      { id, operatorId: 'operator-binh' },
    ]);
    expect((await assign(null)).status).toBe(204);
    expect((await assign(null)).status).toBe(204);
    expect(await mine('operator-binh')).toEqual([]);
    expect(await (await get(`/${id}`)).json()).not.toHaveProperty('operatorId');

    const historyResponse = await get(`/${id}/history`);
    const history =
      (await historyResponse.json()) as DepartureOperationHistoryResponse;
    expect(history.items).toHaveLength(3);
    expect(history.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          actorUserId: 'booking-staff',
          occurredAt: '2029-12-01T17:30:00.000Z',
          action: 'operator_changed',
          detailsJson: expect.stringContaining('operator-binh'),
        }),
      ]),
    );
    const events = await fixture.postgres.query(
      "SELECT event FROM audit_outbox WHERE event->'target'->>'id' = $1",
      [id],
    );

    expect(events).toHaveLength(3);
    expect(events).toContainEqual({
      event: expect.objectContaining({
        action: 'departure.assign_operator',
        target: {
          type: 'departure',
          id,
          code: expect.stringMatching(/^KH-\d{3,}$/),
        },
        actor: { type: 'staff', userId: 'booking-staff' },
        occurredAt: '2029-12-01T17:30:00.000Z',
        changes: {
          details: {
            fields: [
              {
                name: 'operatorId',
                before: 'operator-an',
                after: 'operator-binh',
              },
            ],
          },
        },
      }),
    });
  });
});

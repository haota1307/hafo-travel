import { of } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import type {
  Booking,
  DepartureManifestResponse,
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

describePostgres('departure attendance over BFF HTTP', () => {
  const fixture = bookingFixture();
  let base: string;

  beforeAll(async () => {
    await fixture.initialize();
    base = await fixture.start({
      now: () => new Date('2030-01-11T14:00:00Z'),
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
              'booking.confirm',
              'booking.get_detail',
              'booking.get_all',
              'booking.change_departure',
              'booking.cancel',
              ...(request.get('x-test-no-operations')
                ? []
                : [
                    'UI:dashboard/departure-operations',
                    'departure_operation.get_all',
                    'departure_operation.get_detail',
                  ]),
              ...(request.get('x-test-no-attendance')
                ? []
                : ['departure_operation.attendance']),
              ...(request.get('x-test-update')
                ? ['booking.update', 'departure_operation.update']
                : []),
            ],
    });
  }, 20_000);

  afterAll(fixture.close, 20_000);

  it('records group and individual attendance, preserves identity and keeps attendance private', async () => {
    const departureId = await fixture.departure(10);
    const basePath = base + '/departure-operations/' + departureId;
    const created = await fixture.create({
      ...fixture.body,
      departureId,
      adultCount: 3,
      childCount: 0,
      infantCount: 0,
      customerUserId: 'booking-owner',
      passengers: [
        { name: 'Same name', ageGroup: 'adult' },
        { name: 'Same name', ageGroup: 'adult' },
      ],
    });
    expect(created.status).toBe(201);
    const booking = (await created.json()) as Booking;
    const bookingPath = base + '/bookings/' + booking.id;
    expect(
      (await fetch(bookingPath + '/confirm', { method: 'POST' })).status,
    ).toBe(201);

    const write = (
      path: string,
      method: string,
      body: unknown,
      headers?: Record<string, string>,
    ) =>
      fetch(path, {
        method,
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', ...headers },
      });
    const attend = (
      status: string,
      rowKey?: string,
      headers?: Record<string, string>,
    ) =>
      write(
        basePath + '/attendance',
        'PUT',
        { bookingId: booking.id, status, rowKey },
        headers,
      );
    const manifest = async () =>
      (
        (await (
          await fetch(basePath + '/manifest')
        ).json()) as DepartureManifestResponse
      ).groups[0].rows;

    expect((await attend('present')).status).toBe(409);
    expect(
      (
        await write(
          basePath + '/meeting',
          'PUT',
          {
            date: '2030-01-11',
            time: '22:00',
            locationName: 'Meeting place',
            address: '1 Meeting Street',
          },
          { 'x-test-update': '1' },
        )
      ).status,
    ).toBe(200);
    expect(
      (await fetch(basePath + '/start-gathering', { method: 'POST' })).status,
    ).toBe(204);
    const [first, second, slot] = await manifest();
    expect(
      (await attend('present', first.key, { 'x-test-no-attendance': '1' }))
        .status,
    ).toBe(403);
    expect((await attend('present', slot.key)).status).toBe(409);
    expect((await attend('present')).status).toBe(204);
    expect((await attend('absent', second.key)).status).toBe(204);
    expect(
      (await manifest()).map(({ attendanceStatus }) => attendanceStatus),
    ).toEqual(['present', 'absent', 'unmarked']);
    expect(await (await fetch(basePath)).json()).toMatchObject({
      presentPassengers: 1,
      absentPassengers: 1,
      unmarkedPassengers: 1,
    });
    expect(await (await fetch(bookingPath)).json()).toMatchObject({
      passengers: [
        { attendanceStatus: 'present' },
        { attendanceStatus: 'absent' },
      ],
    });
    const bookingOnly = await fetch(bookingPath, {
      headers: { 'x-test-no-operations': '1' },
    });
    expect(bookingOnly.status).toBe(200);
    expect(JSON.stringify(await bookingOnly.json())).not.toContain(
      'attendanceStatus',
    );
    const customer = await fetch(base + '/account/bookings/' + booking.id, {
      headers: { 'x-test-actor': 'booking-owner' },
    });
    expect(customer.status).toBe(200);
    expect(JSON.stringify(await customer.json())).not.toContain(
      'attendanceStatus',
    );
    const rename = (passengers: unknown[]) =>
      write(
        bookingPath + '/passengers',
        'PATCH',
        { passengers },
        { 'x-test-update': '1' },
      );
    expect(
      (
        await rename([
          { id: second.key, name: 'Second edited', ageGroup: 'adult' },
          { id: first.key, name: 'First edited', ageGroup: 'adult' },
        ])
      ).status,
    ).toBe(200);
    expect(
      (await manifest()).map(({ name, attendanceStatus }) => [
        name,
        attendanceStatus,
      ]),
    ).toEqual([
      ['Second edited', 'absent'],
      ['First edited', 'present'],
      [undefined, 'unmarked'],
    ]);
    expect(
      (
        await rename([
          { id: second.key, name: 'Second edited', ageGroup: 'adult' },
        ])
      ).status,
    ).toBe(409);
    expect((await attend('absent', slot.key)).status).toBe(204);
    const addPath = basePath + '/manifest/' + booking.id + '/passengers';
    const add = {
      action: 'add',
      passenger: { name: 'Guest just arrived', ageGroup: 'adult' },
    };
    expect((await write(addPath, 'PATCH', add)).status).toBe(403);
    expect(
      (await write(addPath, 'PATCH', add, { 'x-test-update': '1' })).status,
    ).toBe(204);
    const afterAdd = await manifest();
    expect(
      afterAdd.find(({ name }) => name === add.passenger.name),
    ).toMatchObject({ attendanceStatus: 'unmarked' });
    expect(afterAdd.some(({ key }) => key === slot.key)).toBe(false);

    const replacement = {
      action: 'replace',
      passengerId: first.key,
      passenger: { name: 'Replacement', ageGroup: 'adult' },
    };
    expect(
      (await write(addPath, 'PATCH', replacement, { 'x-test-update': '1' }))
        .status,
    ).toBe(409);
    expect(
      (await manifest()).find(({ key }) => key === first.key),
    ).toMatchObject({ attendanceStatus: 'present' });
    expect(
      (
        await write(
          addPath,
          'PATCH',
          { ...replacement, confirmPresentRemoval: true },
          { 'x-test-update': '1' },
        )
      ).status,
    ).toBe(204);
    const replaced = (await manifest()).find(
      ({ name }) => name === replacement.passenger.name,
    );
    expect(replaced).toMatchObject({ attendanceStatus: 'unmarked' });
    expect(replaced?.key).not.toBe(first.key);
    expect((await attend('unmarked', second.key)).status).toBe(204);
    const history = (await (
      await fetch(basePath + '/history')
    ).json()) as DepartureOperationHistoryResponse;
    expect(history.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: 'attendance_updated',
          actorUserId: 'booking-staff',
          occurredAt: '2030-01-11T14:00:00.000Z',
        }),
      ]),
    );
  });
  it('clears active attendance across moves and cancellation while preserving the original departure history', async () => {
    const source = await fixture.departure();
    const target = await fixture.departure();
    const closed = await fixture.departure(10, '2030-01-12', 0, 0, 'closed');
    const path = (id: string) => base + '/departure-operations/' + id;
    const created = await fixture.create({
      ...fixture.body,
      departureId: source,
      adultCount: 1,
      childCount: 0,
      infantCount: 0,
      passengers: [{ name: 'Moving guest', ageGroup: 'adult' }],
    });
    const booking = (await created.json()) as Booking;
    const bookingPath = base + '/bookings/' + booking.id;
    const write = (path: string, method: string, body: unknown) =>
      fetch(path, {
        method,
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', 'x-test-update': '1' },
      });
    const move = (departureId: string) =>
      write(bookingPath + '/change-departure', 'POST', { departureId });
    const mark = (status: string) =>
      write(path(source) + '/attendance', 'PUT', {
        bookingId: booking.id,
        status,
      });
    const manifest = async (departureId: string) =>
      (await (
        await fetch(path(departureId) + '/manifest')
      ).json()) as DepartureManifestResponse;

    expect(
      (await fetch(bookingPath + '/confirm', { method: 'POST' })).status,
    ).toBe(201);
    expect(
      (
        await write(path(source) + '/meeting', 'PUT', {
          date: '2030-01-11',
          time: '22:00',
          locationName: 'Meeting place',
          address: '1 Meeting Street',
        })
      ).status,
    ).toBe(200);
    expect(
      (await fetch(path(source) + '/start-gathering', { method: 'POST' }))
        .status,
    ).toBe(204);
    expect((await mark('present')).status).toBe(204);
    expect((await move(closed)).status).toBe(409);
    expect((await manifest(source)).groups[0].rows[0]).toMatchObject({
      attendanceStatus: 'present',
    });

    const [attendance, changed] = await Promise.all([
      mark('absent'),
      move(target),
    ]);
    expect([204, 409]).toContain(attendance.status);
    expect(changed.status).toBe(201);
    expect((await manifest(source)).groups).toEqual([]);
    expect((await manifest(target)).groups[0].rows[0]).toMatchObject({
      attendanceStatus: 'unmarked',
    });
    expect((await move(source)).status).toBe(201);
    expect((await manifest(source)).groups[0].rows[0]).toMatchObject({
      attendanceStatus: 'unmarked',
    });

    expect((await mark('present')).status).toBe(204);
    expect(
      (await write(bookingPath + '/cancel', 'POST', { reason: 'other' }))
        .status,
    ).toBe(201);
    expect((await manifest(source)).groups).toEqual([]);
    const history = (await (
      await fetch(path(source) + '/history')
    ).json()) as DepartureOperationHistoryResponse;
    expect(
      history.items.filter(
        ({ action }: { action: string }) => action === 'attendance_updated',
      ),
    ).toHaveLength(attendance.status === 204 ? 3 : 2);
  });
});

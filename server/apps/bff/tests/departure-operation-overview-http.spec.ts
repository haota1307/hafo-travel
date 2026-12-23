import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import type { Booking } from '@common/interfaces/grpc/booking/v1/booking';

import { DepartureOperationsController } from '@bff/booking/controllers/departure-operations.controller';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';

import { DepartureOperationsRpcController } from '@booking/departure-operations/controllers/departure-operations.controller';
import { DepartureOperationsRepository } from '@booking/departure-operations/repositories/departure-operations.repository';
import { DepartureOperatorRepository } from '@booking/departure-operations/repositories/departure-operator.repository';
import { DepartureOperationsService } from '@booking/departure-operations/services/departure-operations.service';

describePostgres(
  'departure operations overview over BFF HTTP and Booking gRPC',
  () => {
    const fixture = bookingFixture();
    const overviewGrants = [
      'UI:dashboard',
      'UI:dashboard/departure-operations',
      'departure_operation.get_all',
    ];
    let base: string;
    let now = new Date('2029-12-20T08:00:00Z');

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
          controllers: [DepartureOperationsController],
          providers: [
            {
              provide: GRPC_SERVICES.IDENTITY_SERVICE,
              useValue: { getService: () => ({}) },
            },
          ],
        },
        permissions: (request) =>
          [
            ...overviewGrants,
            'departure_operation.get_detail',
            'departure_operation.update',
            'UI:dashboard/bookings',
            'booking.get_all',
            'booking.create',
            'booking.confirm',
            'booking.cancel',
            'booking.update',
          ].filter((grant) => grant !== request.get('x-omit-grant')),
      });
    }, 20_000);

    afterAll(fixture.close, 20_000);

    async function book(departureId: string, confirm = true) {
      const created = await fixture.create({
        ...fixture.body,
        departureId,
        passengers: [{ name: 'Nguyễn Văn An', ageGroup: 'adult' }],
      });
      expect(created.status).toBe(201);
      const booking = (await created.json()) as Booking;

      if (confirm) {
        const response = await fetch(`${base}/bookings/${booking.id}/confirm`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        });
        expect(response.status).toBe(201);
      }

      return booking;
    }

    it('counts the first and seventh Vietnamese dates and matches both filtered lists', async () => {
      const first = await fixture.departure(16, '2029-12-23');
      const last = await fixture.departure(16, '2029-12-29');
      const previous = await fixture.departure(16, '2029-12-22');
      const next = await fixture.departure(16, '2029-12-30');
      const departed = await fixture.departure(16, '2029-12-24');
      const held = await fixture.departure(16, '2029-12-25');

      const firstBooking = await book(first);

      for (const id of [last, previous, next, departed, first]) {
        await book(id);
      }

      await book(held, false);
      await fixture.postgres.query(
        "UPDATE departures SET status = 'closed' WHERE id = $1",
        [last],
      );
      await fixture.postgres.query(
        "UPDATE departures SET status = 'closed', operation_status = 'departed' WHERE id = $1",
        [departed],
      );
      now = new Date('2029-12-22T17:00:00Z');

      const path = `${base}/departure-operations`;
      const response = await fetch(`${path}/overview`);
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(await response.json()).toEqual({
        dateFrom: '2029-12-23',
        dateTo: '2029-12-29',
        missingMeetingDepartures: 2,
        missingPassengers: 9,
      });

      const filters =
        'dateFrom=2029-12-23&dateTo=2029-12-29&excludeDeparted=true';
      const meetings = await fetch(
        `${path}?${filters}&missingMeeting=true&hasConfirmedBookings=true`,
      );
      expect(meetings.status).toBe(200);
      expect(await meetings.json()).toMatchObject({
        total: 2,
        items: [{ id: first }, { id: last }],
      });

      const passengers = await Promise.all(
        [1, 2].map(async (page) => {
          const result = await fetch(
            `${path}?${filters}&missingPassengers=true&limit=1&page=${page}`,
          );
          expect(result.status).toBe(200);
          expect(result.headers.get('cache-control')).toBe('no-store');

          return result.json();
        }),
      );
      expect(passengers).toMatchObject([
        { total: 2, items: [{ id: first, missingPassengers: 6 }] },
        { total: 2, items: [{ id: last, missingPassengers: 3 }] },
      ]);

      const meeting = await fetch(`${path}/${first}/meeting`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: '2029-12-23',
          time: '08:00',
          locationName: 'Điểm tập trung',
          address: '12 Nguyễn Huệ',
        }),
      });
      expect(meeting.status).toBe(200);

      const updated = await fetch(
        `${base}/bookings/${firstBooking.id}/passengers`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            passengers: [
              ...firstBooking.passengers,
              { name: 'Nguyễn An', ageGroup: 'adult' },
              { name: 'Nguyễn Bình', ageGroup: 'child' },
              { name: 'Nguyễn Mai', ageGroup: 'infant' },
            ],
          }),
        },
      );
      expect(updated.status).toBe(200);
      expect(await (await fetch(`${path}/overview`)).json()).toEqual({
        dateFrom: '2029-12-23',
        dateTo: '2029-12-29',
        missingMeetingDepartures: 1,
        missingPassengers: 6,
      });
    });

    it('requires overview access and both departure operation list grants', async () => {
      const path = `${base}/departure-operations/overview`;

      for (const grant of overviewGrants) {
        const response = await fetch(path, {
          headers: { 'x-omit-grant': grant },
        });
        expect(response.status).toBe(403);
      }

      const response = await fetch(path, {
        headers: { 'x-omit-grant': 'departure_operation.get_detail' },
      });
      expect(response.status).toBe(200);
    });
  },
);

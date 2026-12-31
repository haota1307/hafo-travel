import type {
  Booking,
  BookingHistoryList,
  CustomerBookingDetail,
} from '@common/interfaces/grpc/booking/v1/booking';

import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';

describePostgres(
  'customer booking edits over BFF HTTP and Booking gRPC',
  () => {
    const fixture = bookingFixture();
    const owner = 'booking-owner';
    const contact = {
      name: 'Nguyễn Minh',
      email: 'minh@example.com',
      phoneNumber: '0901234567',
    };
    let now: Date;
    let base: string;

    beforeAll(async () => {
      await fixture.initialize();

      base = await fixture.start({
        now: () => now,
        http: { controllers: [CustomerBookingsController] },
        permissions: (request) =>
          request.get('x-test-actor')
            ? []
            : [
                'UI:dashboard/bookings',
                'booking.create',
                'booking.confirm',
                'booking.get_all',
                'booking.cancel',
                ...(request.get('x-test-no-update') ? [] : ['booking.update']),
              ],
      });
    }, 20_000);

    beforeEach(() => {
      now = new Date('2029-12-01T03:00:00.000Z');
    });

    afterAll(fixture.close, 20_000);

    function update(id: string, section: string, body: unknown, actor = owner) {
      return fetch(`${base}/account/bookings/${id}/${section}?locale=en`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'x-test-actor': actor },
        body: JSON.stringify(body),
      });
    }

    async function detail(id: string) {
      const response = await fetch(`${base}/account/bookings/${id}?locale=en`, {
        headers: { 'x-test-actor': owner },
      });

      expect(response.status).toBe(200);

      return response.json() as Promise<CustomerBookingDetail>;
    }

    async function staffDetail(id: string) {
      const response = await fetch(`${base}/bookings/${id}`);

      expect(response.status).toBe(200);

      return response.json() as Promise<Booking>;
    }

    function staffUpdate(id: string, passengers: unknown, canUpdate = true) {
      return fetch(`${base}/bookings/${id}/passengers?locale=en`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(canUpdate ? {} : { 'x-test-no-update': 'true' }),
        },
        body: JSON.stringify({ passengers }),
      });
    }

    async function history(id: string) {
      const response = await fetch(`${base}/bookings/${id}/history`);

      expect(response.status).toBe(200);

      return response.json() as Promise<BookingHistoryList>;
    }

    async function create() {
      const departureId = await fixture.departure(20);
      const response = await fixture.create({
        ...fixture.body,
        departureId,
        customerUserId: owner,
        adultCount: 7,
        childCount: 2,
        infantCount: 1,
        passengers: [
          { name: 'Existing guest', ageGroup: 'adult', note: 'Staff only' },
        ],
      });

      expect(response.status).toBe(201);

      return response.json() as Promise<Booking>;
    }

    it('preserves passenger IDs and notes across edits by the owner and staff', async () => {
      const {
        id,
        passengers: [existing],
      } = await create();
      const {
        BookingPassengerIds1796256000047,
      } = require('@booking/migrations/1796256000047-booking-passenger-ids.cjs');
      await fixture.postgres.transaction(async (manager) => {
        await manager.query(
          "UPDATE bookings SET data = jsonb_set(data, '{passengers}', $2) WHERE id = $1",
          [
            id,
            JSON.stringify([
              existing,
              {
                name: existing.name,
                ageGroup: 'adult',
                note: 'Second staff note',
              },
            ]),
          ],
        );
        await new BookingPassengerIds1796256000047().up(manager.queryRunner);
      });

      const [original, legacy] = (await detail(id)).passengers;
      expect(original.id).toBe(existing.id);
      expect(legacy.id).toEqual(expect.any(String));
      expect(legacy.id).not.toBe(original.id);

      const customerPassengers = [
        { ...original, name: 'Edited guest', note: 'Customer note' },
        legacy,
        { name: 'New guest', ageGroup: 'adult' },
      ];

      expect(
        (await update(id, 'passengers', { passengers: customerPassengers }))
          .status,
      ).toBe(200);
      const [first, second, added] = (await staffDetail(id)).passengers;

      expect(first).toMatchObject({ id: original.id, note: 'Staff only' });
      expect(second).toMatchObject({
        id: legacy.id,
        note: 'Second staff note',
      });
      expect(added).toMatchObject({
        id: expect.any(String),
        name: 'New guest',
      });
      expect(new Set([first.id, second.id, added.id]).size).toBe(3);
      expect(
        (
          await staffUpdate(id, [
            added,
            second,
            { ...first, name: 'Corrected guest', dateOfBirth: '2010-01-12' },
          ])
        ).status,
      ).toBe(200);

      const saved = await staffDetail(id);
      expect(saved.passengers).toMatchObject([
        { id: added.id, name: 'New guest' },
        { id: second.id, name: existing.name, note: 'Second staff note' },
        {
          id: first.id,
          name: 'Corrected guest',
          dateOfBirth: '2010-01-12',
          note: 'Staff only',
        },
      ]);
      const customerDetail = await detail(id);
      expect(customerDetail.passengers).toMatchObject([
        { id: added.id, name: 'New guest' },
        { id: second.id, name: existing.name },
        { id: first.id, name: 'Corrected guest', note: 'Customer note' },
      ]);
      expect(JSON.stringify(customerDetail)).not.toContain('Staff only');
      expect(JSON.stringify(customerDetail)).not.toContain('Second staff note');

      expect(
        (
          await staffUpdate(id, [
            { name: 'Corrected guest', ageGroup: 'adult' },
            second,
            added,
          ])
        ).status,
      ).toBe(200);

      const replaced = await detail(id);
      expect(replaced.passengers[0].id).toEqual(expect.any(String));
      expect(replaced.passengers[0].id).not.toBe(first.id);
      expect(replaced.passengers.slice(1)).toMatchObject([
        { id: second.id, name: existing.name },
        { id: added.id, name: 'New guest' },
      ]);
    });

    it('rejects reused and foreign passenger IDs and unauthorised edits without changing either booking', async () => {
      const first = await create();
      const other = await create();
      const before = await staffDetail(first.id);
      const beforeOther = await staffDetail(other.id);
      const historyBefore = await history(first.id);
      const historyBeforeOther = await history(other.id);
      const [passenger] = before.passengers;
      const [foreign] = beforeOther.passengers;

      for (const passengers of [[passenger, passenger], [foreign]]) {
        expect((await staffUpdate(first.id, passengers)).status).toBe(409);
        expect(
          (await update(first.id, 'passengers', { passengers })).status,
        ).toBe(409);
      }

      expect((await staffUpdate(first.id, [], false)).status).toBe(403);
      expect(
        (
          await update(
            first.id,
            'passengers',
            { passengers: [] },
            'other-account',
          )
        ).status,
      ).toBe(404);

      expect(await staffDetail(first.id)).toEqual(before);
      expect(await staffDetail(other.id)).toEqual(beforeOther);
      expect(await history(first.id)).toEqual(historyBefore);
      expect(await history(other.id)).toEqual(historyBeforeOther);
    });

    it('saves contact edits and a partial manifest through the last minute before departure in Vietnam', async () => {
      const { id } = await create();
      const confirmed = await fetch(`${base}/bookings/${id}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      expect(confirmed.status).toBe(201);

      now = new Date('2030-01-11T16:59:00.000Z');

      const original = await detail(id);
      expect(original).toMatchObject({ canEditDetails: true });
      expect((await update(id, 'contact', contact)).status).toBe(200);

      now = new Date('2030-01-11T16:59:59.999Z');

      const passengers = [
        {
          name: contact.name,
          phoneNumber: contact.phoneNumber,
          ageGroup: 'adult',
        },
        {
          ...original.passengers[0],
          name: 'Renamed guest',
          note: 'Customer note',
        },
        { name: 'Child', ageGroup: 'child', dateOfBirth: '2028-01-12' },
      ];
      const saved = await update(id, 'passengers', { passengers });
      expect(saved.status).toBe(200);
      const body = (await saved.json()) as CustomerBookingDetail;
      expect(body).toMatchObject({
        ...contact,
        adultCount: 7,
        childCount: 2,
        infantCount: 1,
        passengers: [
          passengers[0],
          { name: 'Renamed guest', ageGroup: 'adult', note: 'Customer note' },
          passengers[2],
        ],
        canEditDetails: true,
      });
      expect(JSON.stringify(body)).not.toContain('Staff only');
      expect(JSON.stringify(body)).not.toContain(fixture.body.note);
      expect((await detail(id)).history.map(({ action }) => action)).toEqual([
        'created',
        'confirmed',
        'contact_updated',
        'passengers_updated',
      ]);

      const staffRead = await fetch(`${base}/bookings/${id}`);
      expect(await staffRead.json()).toMatchObject({
        customerUserId: owner,
        note: fixture.body.note,
        passengers: [
          passengers[0],
          { name: 'Renamed guest', ageGroup: 'adult', note: 'Staff only' },
          passengers[2],
        ],
      });

      now = new Date('2030-01-11T17:00:00.000Z');

      expect(
        (await update(id, 'contact', { ...contact, name: 'Too late' })).status,
      ).toBe(409);
      expect((await update(id, 'passengers', { passengers: [] })).status).toBe(
        409,
      );
      expect(await detail(id)).toEqual({
        ...body,
        tripPhase: 'in_progress',
        canEditDetails: false,
        canEditPassengers: false,
        canRequestCancellation: false,
        canRequestDepartureChange: false,
      });
    });

    it('rejects another account, invalid groups, incorrect age and cancelled bookings without changing details', async () => {
      const { id } = await create();
      const before = await detail(id);

      expect(
        (await update(id, 'contact', contact, 'other-account')).status,
      ).toBe(404);
      expect(
        (await update(id, 'passengers', { passengers: [] }, 'other-account'))
          .status,
      ).toBe(404);
      expect(
        (
          await update(id, 'passengers', {
            passengers: [
              { name: 'Infant one', ageGroup: 'infant' },
              { name: 'Infant two', ageGroup: 'infant' },
            ],
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await update(id, 'passengers', {
            passengers: [
              { name: 'Child', ageGroup: 'child', dateOfBirth: '2028-01-13' },
            ],
          })
        ).status,
      ).toBe(400);
      expect(await detail(id)).toEqual(before);

      const cancelled = await fetch(`${base}/bookings/${id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'customer_requested' }),
      });
      expect(cancelled.status).toBe(201);
      const cancelledDetail = await detail(id);
      expect(cancelledDetail).toMatchObject({ canEditDetails: false });
      expect((await update(id, 'contact', contact)).status).toBe(409);
      expect((await update(id, 'passengers', { passengers: [] })).status).toBe(
        409,
      );
      expect(await detail(id)).toEqual(cancelledDetail);
    });
  },
);

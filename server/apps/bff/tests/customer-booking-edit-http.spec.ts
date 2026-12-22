import type {
  Booking,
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
        canEditDetails: false,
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

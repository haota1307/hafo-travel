import { randomUUID } from 'node:crypto';

import type { CustomerBookingCreationSummary } from '@common/interfaces/grpc/booking/v1/booking';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';
import { bookingEmailFixture } from '@bff/test/fixtures/booking-email.fixture';
import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import { bookingFixture } from '@bff/test/fixtures/booking.fixture';
import {
  describeNotifications,
  notificationFixture,
} from '@bff/test/fixtures/notification.fixture';

describeNotifications(
  'booking holds over BFF HTTP, Kafka and Notification gRPC',
  () => {
    const booking = bookingFixture();
    const retention = new Date('2030-01-11T03:00:00.000Z');
    const inbox = notificationFixture(undefined, { now: () => retention });
    const mailer = bookingEmailFixture(true);
    const customer = randomUUID();
    const now = new Date('2030-01-11T03:00:00.000Z');
    let base: string;

    beforeAll(async () => {
      mailer.start();
      await booking.initialize();
      await booking.postgres.query(
        `INSERT INTO tour_locales (tour_id, locale, version, draft_page, published_page, published_at)
       VALUES ($1, 'vi', 1, '{}', '{}', now())`,
        [booking.tourId],
      );
      const http = await inbox.initialize();
      base = await booking.start({
        now: () => now,
        permissions: (request) =>
          request.get('x-test-actor')
            ? []
            : ['UI:dashboard/bookings', 'booking.create'],
        rpc: { providers: mailer.providers },
        http: {
          ...http,
          controllers: [...http.controllers, CustomerBookingsController],
        },
      });
    }, 30000);

    afterAll(async () => {
      await inbox.close();
      await booking.close();
      mailer.close();
    }, 20000);

    function create(
      departureId = booking.departureId,
      expectedChildPriceVnd = 5900000,
    ) {
      return fetch(`${base}/account/bookings?locale=vi`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': randomUUID(),
          'x-test-actor': customer,
        },
        body: JSON.stringify({
          ...booking.body,
          departureId,
          phoneNumber: '0901234567',
          expectedAdultPriceVnd: 7900000,
          expectedChildPriceVnd,
          expectedInfantPriceVnd: 0,
        }),
      });
    }

    it('delivers the saved hold once after recovery and restricts read state to its owner', async () => {
      const response = await create();
      expect(response.status).toBe(201);
      const {
        booking: { id, code },
      } = (await response.json()) as {
        booking: CustomerBookingCreationSummary;
      };
      expect((await create()).status).toBe(200);
      await waitForKafka(() =>
        mailer.attempts.some(({ text }) => Boolean(text?.includes(code))),
      );
      await inbox.publishFrom(booking.postgres);
      const replay = await inbox.serveDuringOutage(undefined, 2);
      await replay();
      const { items } = await inbox.waitForCount(base, customer, 1);
      expect(items).toEqual([
        {
          id: expect.any(String),
          type: 'BOOKING_HELD',
          priority: 'NORMAL',
          occurredAt: now.toISOString(),
          readAt: null,
          target: { kind: 'CUSTOMER_BOOKING', id },
          data: {
            bookingCode: code,
            holdExpiresAt: '2030-01-11T03:30:00.000Z',
          },
        },
      ]);
      const stranger = randomUUID();
      expect(await inbox.list(base, stranger)).toEqual({
        items: [],
        total: 0,
        unreadCount: 0,
      });
      expect((await inbox.markRead(base, stranger, items[0].id)).status).toBe(
        404,
      );
      expect((await inbox.list(base, customer)).unreadCount).toBe(1);
      expect(
        await (await inbox.markRead(base, customer, items[0].id)).json(),
      ).toEqual({ unreadCount: 0 });
      const read = await inbox.list(base, customer);
      expect(read.items[0].readAt).toEqual(expect.any(String));
      await inbox.markRead(base, customer, items[0].id);
      await replay();
      expect(await inbox.list(base, customer)).toEqual(read);
      const unlinked = await booking.create({
        ...booking.body,
        departureId: await booking.departure(),
      });
      expect(unlinked.status).toBe(201);
      expect((await create(await booking.departure(), 1000)).status).toBe(200);
      await inbox.temporaryOutage(async () => {
        expect((await create(await booking.departure(), 0)).status).toBe(201);
      });
      const next = await inbox.waitForCount(base, customer, 1);
      expect(next.total).toBe(2);

      now.setTime(Date.parse('2030-01-11T16:59:59Z'));
      expect(
        (await create(await booking.departure(10, '2030-01-30'), 0)).status,
      ).toBe(201);
      const last = await inbox.waitForCount(base, customer, 2);

      now.setTime(Date.parse('2030-01-11T17:00:00Z'));
      expect(
        (await create(await booking.departure(10, '2030-01-30'), 0)).status,
      ).toBe(201);
      await inbox.waitForCount(base, customer, 3);

      const filters = {
        status: 'unread',
        type: 'BOOKING_HELD',
        from: '2030-01-11',
        to: '2030-01-11',
        limit: '1',
      };
      expect(await inbox.list(base, customer, filters)).toEqual({
        items: [last.items[0]],
        total: 2,
        unreadCount: 3,
      });
      expect(
        await inbox.list(base, customer, { ...filters, page: '2' }),
      ).toEqual({
        items: next.items.filter((item) => !item.readAt),
        total: 2,
        unreadCount: 3,
      });
      expect(
        await inbox.list(base, customer, { ...filters, status: 'read' }),
      ).toEqual({
        items: read.items,
        total: 1,
        unreadCount: 3,
      });
      expect(
        await inbox.list(base, customer, {
          ...filters,
          type: 'PASSWORD_CHANGED',
        }),
      ).toEqual({
        items: [],
        total: 0,
        unreadCount: 3,
      });

      const update = (method: string, path: string, read?: boolean) =>
        fetch(base + '/notifications/' + path, {
          method,
          headers: {
            'x-test-actor': customer,
            'Content-Type': 'application/json',
          },
          body: read === undefined ? undefined : JSON.stringify({ read }),
        });
      const [first] = (await inbox.list(base, customer, { limit: '1' })).items;
      expect(await (await update('PATCH', 'read')).json()).toEqual({
        unreadCount: 0,
      });
      expect((await inbox.list(base, customer, { status: 'read' })).total).toBe(
        4,
      );

      for (let attempt = 0; attempt < 2; attempt++) {
        expect(
          await (await update('PATCH', first.id + '/read', false)).json(),
        ).toEqual({ unreadCount: 1 });
      }

      expect(await (await update('DELETE', 'read')).json()).toEqual({
        unreadCount: 1,
      });
      const remaining = { items: [first], total: 1, unreadCount: 1 };
      expect(await inbox.list(base, customer)).toEqual(remaining);
      await replay();
      expect(await inbox.list(base, customer)).toEqual(remaining);

      retention.setTime(Date.parse(first.occurredAt) + 180 * 86400000 - 1);
      expect(await inbox.list(base, customer)).toEqual(remaining);
      retention.setTime(retention.getTime() + 2);
      await inbox.waitForCount(base, customer, 0);
      await replay();
      expect((await inbox.list(base, customer)).total).toBe(0);
    }, 90000);
  },
);

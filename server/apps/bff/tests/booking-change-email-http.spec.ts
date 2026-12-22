import assert from 'node:assert/strict';

import type {
  Booking,
  CustomerBookingDetail,
} from '@common/interfaces/grpc/booking/v1/booking';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';

import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import { bookingEmailFixture } from '@bff/test/fixtures/booking-email.fixture';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';

describePostgres(
  'Booking cancellation and departure emails through BFF HTTP',
  () => {
    const fixture = bookingFixture();
    const mailer = bookingEmailFixture(true);
    const owner = { 'x-test-actor': 'customer-a' };
    const initialTime = new Date('2029-12-01T03:00:00.000Z');
    let now = initialTime;
    let base: string;

    beforeAll(async () => {
      mailer.start();
      await fixture.initialize();
      base = await fixture.start({
        now: () => now,
        permissions: (request) =>
          request.get('x-test-actor')
            ? []
            : [
                'UI:dashboard/bookings',
                'booking.create',
                'booking.get_all',
                'booking.confirm',
                'booking.cancel',
                'booking.change_departure',
              ],
        http: { controllers: [CustomerBookingsController] },
        rpc: { providers: mailer.providers },
      });
    }, 20_000);

    beforeEach(() => {
      now = initialTime;
    });

    afterAll(async () => {
      await fixture.close();
      mailer.close();
    }, 20_000);

    async function create(date?: string) {
      const response = await fixture.create({
        ...fixture.body,
        departureId: await fixture.departure(2, date),
        customerUserId: owner['x-test-actor'],
        email: 'booking-contact@example.test',
        adultCount: 1,
        childCount: 0,
        infantCount: 0,
      });
      expect(response.status).toBe(201);

      return response.json() as Promise<Booking>;
    }

    function post(path: string, body: unknown, headers = {}) {
      return fetch(`${base}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body),
      });
    }

    async function detail(id: string) {
      const response = await fetch(`${base}/account/bookings/${id}`, {
        headers: owner,
      });
      expect(response.status).toBe(200);

      return response.json() as Promise<CustomerBookingDetail>;
    }

    async function createConfirmed(date?: string) {
      const booking = await create(date);
      expect((await post(`/bookings/${booking.id}/confirm`, {})).status).toBe(
        201,
      );

      return booking;
    }

    async function requestChange(booking: Booking, date: string) {
      const departureId = await fixture.departure(2, date);
      await fixture.postgres.query(
        'UPDATE departures SET price_vnd = 8400000 WHERE id = $1',
        [departureId],
      );
      const submitted = await post(
        `/account/bookings/${booking.id}/departure-change-request`,
        {
          departureId,
          expectedDepartureDate: date,
          expectedTotalVnd: 8_400_000,
          expectedPriceDifferenceVnd: 500_000,
        },
        owner,
      );
      expect(submitted.status).toBe(201);
      const { customerRequest } = await detail(booking.id);
      assert(customerRequest);

      return customerRequest;
    }

    function resolveChange(id: string, requestId: string, decision: string) {
      return post(
        `/bookings/${id}/departure-change-requests/${requestId}/resolve?locale=en`,
        { decision, reason: 'Reviewed with the customer' },
      );
    }

    function outcomes(code: string) {
      const isOutcome = (message: { subject: string }) =>
        message.subject.includes(code) &&
        message.subject !== `Đã giữ chỗ cho đơn ${code}`;

      return {
        attempts: mailer.attempts.filter(isOutcome),
        sent: [...mailer.emails.values()].filter(isOutcome),
      };
    }

    async function onlyEmail({ code, id }: Booking, subject: string) {
      await waitForKafka(() => outcomes(code).attempts.length >= 2);
      const { attempts, sent } = outcomes(code);

      expect(attempts).toEqual([attempts[0], attempts[0]]);
      expect(sent).toEqual([
        expect.objectContaining({
          to: mailer.accountEmail,
          subject,
          text: expect.stringContaining(
            `${mailer.origin}/vi/account/bookings/${id}`,
          ),
        }),
      ]);

      return sent[0].text;
    }

    it('sends a single confirmation to the owner when a direct cancellation wins concurrent retries', async () => {
      const booking = await create();
      const cancel = () =>
        post(
          `/account/bookings/${booking.id}/cancel?locale=en`,
          { reason: 'customer_requested' },
          owner,
        );

      const results = await Promise.all([cancel(), cancel()]);

      expect(results.map(({ status }) => status).sort()).toEqual([204, 409]);
      expect(await detail(booking.id)).toMatchObject({ status: 'cancelled' });
      expect(await onlyEmail(booking, `Đã hủy đơn ${booking.code}`)).toContain(
        `Đơn ${booking.code} đã được hủy.`,
      );
    }, 15_000);

    it('sends one result with the new departure and price difference after approval', async () => {
      const booking = await createConfirmed();
      const request = await requestChange(booking, '2030-01-13');
      const resolve = () => resolveChange(booking.id, request.id, 'approved');

      const results = await Promise.all([resolve(), resolve()]);

      expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
      expect(await detail(booking.id)).toMatchObject({
        departureDate: '2030-01-13',
        totalVnd: 8_400_000,
        customerRequest: { status: 'approved' },
      });
      const text = await onlyEmail(
        booking,
        `Đã đổi chuyến cho đơn ${booking.code}`,
      );
      expect(text).toContain('13 tháng 1, 2030');
      expect(text).toContain('+500.000');
    }, 15_000);

    it('sends the departure change rejection and preserves the original trip', async () => {
      const booking = await createConfirmed();
      const request = await requestChange(booking, '2030-01-13');
      const resolve = () => resolveChange(booking.id, request.id, 'rejected');

      expect((await resolve()).status).toBe(201);
      expect((await resolve()).status).toBe(409);
      expect(await detail(booking.id)).toMatchObject({
        departureDate: '2030-01-12',
        totalVnd: 7_900_000,
        customerRequest: { status: 'rejected' },
      });
      const text = await onlyEmail(
        booking,
        `Yêu cầu đổi chuyến đơn ${booking.code} đã từ chối`,
      );
      expect(text).toContain('Reviewed with the customer');
    }, 15_000);

    it.each([
      ['2030-01-15', '2030-01-20'],
      ['2030-01-20', '2030-01-15'],
    ])(
      'sends one expiry notice for a change from %s to %s at the earlier departure',
      async (from, to) => {
        const booking = await createConfirmed(from);
        now = new Date('2030-01-14T16:59:59.999Z');
        const request = await requestChange(booking, to);
        expect(request.status).toBe('pending');

        now = new Date('2030-01-14T17:00:00.000Z');
        const results = await Promise.all([
          detail(booking.id),
          detail(booking.id),
        ]);

        for (const result of results) {
          expect(result).toMatchObject({
            status: 'confirmed',
            departureDate: from,
            customerRequest: { status: 'expired' },
          });
        }

        const text = await onlyEmail(
          booking,
          `Yêu cầu đổi chuyến đơn ${booking.code} đã hết hạn`,
        );
        expect(text).toContain('Vui lòng liên hệ hỗ trợ');
        expect(text).toContain(`Đơn ${booking.code} được giữ nguyên.`);
      },
      15_000,
    );

    it('sends one cancellation request expiry notice at departure and leaves the booking confirmed', async () => {
      const booking = await createConfirmed();
      now = new Date('2030-01-11T16:59:59.999Z');
      const submitted = await post(
        `/account/bookings/${booking.id}/cancellation-request`,
        { reason: 'customer_requested' },
        owner,
      );
      expect(submitted.status).toBe(201);
      expect(await detail(booking.id)).toMatchObject({
        customerRequest: { status: 'pending' },
      });

      now = new Date('2030-01-11T17:00:00.000Z');
      const results = await Promise.all([
        detail(booking.id),
        detail(booking.id),
      ]);

      for (const result of results) {
        expect(result).toMatchObject({
          status: 'confirmed',
          customerRequest: { status: 'expired' },
        });
      }

      const text = await onlyEmail(
        booking,
        `Yêu cầu hủy đơn ${booking.code} đã hết hạn`,
      );
      expect(text).toContain('Vui lòng liên hệ hỗ trợ');
      expect(text).toContain(`Đơn ${booking.code} được giữ nguyên.`);
    }, 15_000);

    it('sends one email per staff change and ignores a repeated request for the current departure', async () => {
      const booking = await createConfirmed();
      const target = await fixture.departure(2, '2030-01-13');
      const change = (departureId: string) =>
        post(`/bookings/${booking.id}/change-departure`, { departureId });

      for (const departureId of [target, target, booking.departureId, target]) {
        expect((await change(departureId)).status).toBe(201);
      }

      const cancelled = await post(`/bookings/${booking.id}/cancel`, {
        reason: 'other',
        note: 'Internal cancellation note',
      });
      expect(cancelled.status).toBe(201);
      expect(await detail(booking.id)).toMatchObject({
        departureDate: '2030-01-13',
        status: 'cancelled',
      });

      await waitForKafka(() => outcomes(booking.code).attempts.length >= 8);
      const { attempts, sent } = outcomes(booking.code);
      const changeSubject = `Đã đổi chuyến cho đơn ${booking.code}`;
      const cancellationSubject = `Đã hủy đơn ${booking.code}`;

      expect(attempts).toHaveLength(8);
      expect(sent.map(({ subject }) => subject)).toEqual([
        changeSubject,
        changeSubject,
        changeSubject,
        cancellationSubject,
      ]);
      expect(sent[3].text).not.toContain('Internal cancellation note');
      expect(sent.every(({ to }) => to === mailer.accountEmail)).toBe(true);
    }, 15_000);
  },
);

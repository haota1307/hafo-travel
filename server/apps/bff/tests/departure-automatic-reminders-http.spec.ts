import { notificationFixture } from '@bff/test/fixtures/notification.fixture';
import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import type {
  Booking,
  CustomerBookingDetail,
  DepartureNotificationHistory,
  DepartureNotificationHistoryItem,
} from '@common/interfaces/grpc/booking/v1/booking';

import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import { DepartureNotificationsController } from '@bff/booking/controllers/departure-notifications.controller';
import { DepartureOperationsController } from '@bff/booking/controllers/departure-operations.controller';
import { bookingEmailFixture } from '@bff/test/fixtures/booking-email.fixture';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';

import { DepartureNotificationsRpcController } from '@booking/departure-operations/controllers/departure-notifications.controller';
import { DepartureOperationsRpcController } from '@booking/departure-operations/controllers/departure-operations.controller';
import { DepartureNotificationsRepository } from '@booking/departure-operations/repositories/departure-notifications.repository';
import { DepartureOperationsRepository } from '@booking/departure-operations/repositories/departure-operations.repository';
import { DepartureOperatorRepository } from '@booking/departure-operations/repositories/departure-operator.repository';
import { AutomaticDepartureRemindersService } from '@booking/departure-operations/services/automatic-departure-reminders.service';
import { DepartureNotificationPolicy } from '@booking/departure-operations/services/departure-notification-policy';
import { DepartureNotificationsPublisher } from '@booking/departure-operations/services/departure-notifications.publisher';
import { DepartureNotificationsService } from '@booking/departure-operations/services/departure-notifications.service';
import { DepartureOperationsService } from '@booking/departure-operations/services/departure-operations.service';

describePostgres('automatic departure reminders', () => {
  const fixture = bookingFixture();
  const inbox = process.env['NOTIFICATION_TEST_KAFKA_BROKERS']
    ? notificationFixture()
    : undefined;
  const delivery = bookingEmailFixture(true);
  const owner = { 'x-test-actor': 'customer-a' };
  const meeting = {
    date: '2029-12-24',
    time: '23:00',
    locationName: 'Ga trung tâm',
    locationNameEn: 'Central Station',
    address: '1 Quảng trường Ga',
  };
  let base: string;
  let now = new Date('2029-12-23T15:59:59Z');

  beforeEach(() => {
    now = new Date('2029-12-23T15:59:59Z');
  });

  beforeAll(async () => {
    delivery.start();
    await fixture.initialize();
    const notifications = await inbox?.initialize();
    await inbox?.publishFrom(fixture.postgres);
    base = await fixture.start({
      now: () => now,
      rpc: {
        controllers: [
          DepartureNotificationsRpcController,
          DepartureOperationsRpcController,
        ],
        providers: [
          ...delivery.providers,
          DepartureNotificationsRepository,
          DepartureNotificationPolicy,
          DepartureNotificationsPublisher,
          AutomaticDepartureRemindersService,
          DepartureNotificationsService,
          DepartureOperationsRepository,
          DepartureOperatorRepository,
          DepartureOperationsService,
        ],
      },
      http: {
        controllers: [
          ...(notifications?.controllers ?? []),
          CustomerBookingsController,
          DepartureNotificationsController,
          DepartureOperationsController,
        ],
        providers: [
          ...(notifications?.providers ?? []),
          {
            provide: GRPC_SERVICES.IDENTITY_SERVICE,
            useValue: { getService: () => ({}) },
          },
        ],
      },
      permissions: () => [
        'UI:dashboard/bookings',
        'booking.create',
        'booking.get_all',
        'booking.confirm',
        'booking.cancel',
        'booking.change_departure',
        'UI:dashboard/departure-operations',
        'departure_operation.get_all',
        'departure_operation.get_detail',
        'departure_operation.notify',
        'departure_operation.update',
      ],
    });
    await inbox?.serve(fixture.client);
  }, 20_000);

  afterAll(async () => {
    await inbox?.close();
    await fixture.close();
    delivery.close();
  }, 20_000);

  function post(path: string, body: unknown, headers = {}) {
    return fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  }

  function departure() {
    return fixture.departure(24, '2029-12-25', 1000, 0);
  }

  function departurePath(id: string) {
    return '/departure-operations/' + id;
  }

  async function updateMeeting(id: string, details = meeting) {
    const response = await fetch(base + departurePath(id) + '/meeting', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(details),
    });
    expect(response.status).toBe(200);
  }

  async function createBooking(departureId: string, confirm = true) {
    const response = await fixture.create({
      ...fixture.body,
      departureId,
      customerUserId: owner['x-test-actor'],
    });
    expect(response.status).toBe(201);
    const booking = (await response.json()) as Booking;

    if (confirm) {
      expect(
        (await post('/bookings/' + booking.id + '/confirm', {})).status,
      ).toBe(201);
    }

    return booking;
  }

  async function history(id: string) {
    const response = await fetch(base + departurePath(id) + '/notifications');
    expect(response.status).toBe(200);

    return ((await response.json()) as DepartureNotificationHistory).items;
  }

  async function requestId(id: string) {
    const response = await fetch(base + '/account/bookings/' + id, {
      headers: owner,
    });
    expect(response.status).toBe(200);
    const detail = (await response.json()) as CustomerBookingDetail;
    expect(detail.customerRequest?.id).toBeDefined();

    return detail.customerRequest?.id;
  }

  function attemptsFor(bookingCode: string) {
    return delivery.attempts.filter(
      ({ idempotencyKey, subject }) =>
        idempotencyKey.startsWith('departure-notification/') &&
        subject.endsWith(' ' + bookingCode),
    );
  }

  async function waitForSent(id: string, codes: string[]) {
    const timeout = Date.now() + 6500;
    let sent: DepartureNotificationHistoryItem[];

    do {
      sent = (await history(id)).filter(({ status }) => status === 'sent');

      if (
        codes.every((code) =>
          sent.some(({ bookingCode }) => code === bookingCode),
        )
      ) {
        break;
      }

      await new Promise((resolve) => setTimeout(resolve, 100));
    } while (Date.now() < timeout);

    expect(sent).toEqual(
      expect.arrayContaining(
        codes.map((bookingCode) =>
          expect.objectContaining({ bookingCode, kind: 'automatic_reminder' }),
        ),
      ),
    );

    return sent;
  }

  it('sends once at the Vietnam meeting time minus 24 hours despite a lost response and a later change', async () => {
    const id = await departure();
    await updateMeeting(id);
    const booking = await createBooking(id);
    await new Promise((resolve) => setTimeout(resolve, 1300));
    expect(await history(id)).toEqual([]);

    if (inbox) {
      const early = await inbox.waitForCount(base, 'customer-a', 2);
      expect(
        early.items.some((item) => item.type === 'DEPARTURE_REMINDER'),
      ).toBe(false);
    }

    now = new Date('2029-12-23T16:00:00Z');
    const [sent] = await waitForSent(id, [booking.code]);
    expect(sent).toMatchObject({
      bookingCode: booking.code,
      recipient: fixture.body.email,
      requestedAt: '2029-12-23T16:00:00.000Z',
    });
    expect(
      delivery.commands.filter((command) => command.kind === 'departure'),
    ).toHaveLength(2);
    expect(sent?.actorUserId).toBeUndefined();
    expect(attemptsFor(booking.code)).toHaveLength(2);
    expect(
      new Set(
        attemptsFor(booking.code).map(({ idempotencyKey }) => idempotencyKey),
      ).size,
    ).toBe(1);

    if (inbox) {
      const due = await inbox.waitForCount(base, 'customer-a', 3);
      expect(due.items[0]).toMatchObject({
        type: 'DEPARTURE_REMINDER',
        target: { kind: 'CUSTOMER_MEETING', id: booking.id },
        data: {
          bookingCode: booking.code,
          meetingTime: '23:00',
          meetingDate: meeting.date,
          locationName: meeting.locationName,
          locationNameEn: meeting.locationNameEn,
        },
      });
    }

    await updateMeeting(id, {
      ...meeting,
      time: '22:00',
      locationNameEn: 'North Station',
    });

    if (inbox) {
      const changed = await inbox.waitForCount(base, 'customer-a', 4);
      expect(
        changed.items.filter((item) => item.type === 'DEPARTURE_REMINDER'),
      ).toHaveLength(1);
      expect(
        changed.items.find((item) => item.type === 'DEPARTURE_MEETING_CHANGED')
          ?.data,
      ).toMatchObject({
        meetingTime: '22:00',
        locationName: meeting.locationName,
        locationNameEn: 'North Station',
      });
      expect((await inbox.list(base, 'customer-b')).total).toBe(0);
    }

    await new Promise((resolve) => setTimeout(resolve, 1300));
    expect(await history(id)).toHaveLength(1);
    expect(attemptsFor(booking.code)).toHaveLength(2);
  }, 35_000);

  it('catches up after meeting setup, late confirmation and a move before the appointment', async () => {
    const id = await departure();
    const waiting = await createBooking(id);
    const held = await createBooking(id, false);
    const other = await departure();
    const moved = await createBooking(other);

    now = new Date('2029-12-24T08:00:00Z');
    await new Promise((resolve) => setTimeout(resolve, 1300));
    expect(await history(id)).toEqual([]);

    await updateMeeting(id);
    await waitForSent(id, [waiting.code]);
    expect((await post('/bookings/' + held.id + '/confirm', {})).status).toBe(
      201,
    );
    expect(
      (
        await post('/bookings/' + moved.id + '/change-departure', {
          departureId: id,
        })
      ).status,
    ).toBe(201);

    expect(
      await waitForSent(id, [waiting.code, held.code, moved.code]),
    ).toHaveLength(3);
    expect(await history(other)).toEqual([]);
  }, 20_000);

  it('waits for requests to be withdrawn or rejected and skips cancelled and moved bookings', async () => {
    const id = await departure();
    const targetId = await fixture.departure(24, '2029-12-26', 1000, 0);
    await updateMeeting(id);
    const withdrawing = await createBooking(id);
    const rejecting = await createBooking(id);
    const cancelled = await createBooking(id);
    const moved = await createBooking(id);
    const cancellationPath = '/account/bookings/' + withdrawing.id;
    const changePath = '/account/bookings/' + rejecting.id;
    expect(
      (
        await post(
          cancellationPath + '/cancellation-request',
          {
            reason: 'customer_requested',
          },
          owner,
        )
      ).status,
    ).toBe(201);
    expect(
      (
        await post(
          changePath + '/departure-change-request',
          {
            departureId: targetId,
            expectedDepartureDate: '2029-12-26',
            expectedTotalVnd: 15801000,
            expectedPriceDifferenceVnd: 0,
          },
          owner,
        )
      ).status,
    ).toBe(201);

    expect(
      (
        await post('/bookings/' + cancelled.id + '/cancel', {
          reason: 'customer_requested',
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await post('/bookings/' + moved.id + '/change-departure', {
          departureId: targetId,
        })
      ).status,
    ).toBe(201);

    now = new Date('2029-12-24T08:00:00Z');
    await new Promise((resolve) => setTimeout(resolve, 1300));
    expect(await history(id)).toEqual([]);

    const withdrawal = await requestId(withdrawing.id);
    const rejection = await requestId(rejecting.id);
    expect(
      (
        await post(
          cancellationPath + '/requests/' + withdrawal + '/withdraw',
          {},
          owner,
        )
      ).status,
    ).toBe(201);
    expect(
      (
        await post(
          '/bookings/' +
            rejecting.id +
            '/departure-change-requests/' +
            rejection +
            '/resolve',
          {
            decision: 'rejected',
            reason: 'Reviewed request',
          },
        )
      ).status,
    ).toBe(201);
    expect(
      await waitForSent(id, [withdrawing.code, rejecting.code]),
    ).toHaveLength(2);
    expect(attemptsFor(cancelled.code)).toHaveLength(0);
    expect(attemptsFor(moved.code)).toHaveLength(0);
  }, 20_000);

  it('uses the updated appointment for an unreminded booking and stops at the meeting time', async () => {
    const id = await departure();
    const booking = await createBooking(id);
    await updateMeeting(id);
    await updateMeeting(id, { ...meeting, date: '2029-12-25', time: '01:00' });
    now = new Date('2029-12-23T16:00:00Z');
    await new Promise((resolve) => setTimeout(resolve, 1300));
    expect(await history(id)).toEqual([]);

    now = new Date('2029-12-23T18:00:00Z');
    await waitForSent(id, [booking.code]);

    const missedId = await departure();
    const missed = await createBooking(missedId);
    now = new Date('2029-12-24T16:00:00Z');
    await updateMeeting(missedId);
    await new Promise((resolve) => setTimeout(resolve, 1300));
    expect(await history(missedId)).toEqual([]);
    expect(attemptsFor(missed.code)).toHaveLength(0);
  }, 15_000);
});

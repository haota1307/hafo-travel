import { randomUUID } from 'node:crypto';

import type {
  Booking,
  BookingDepartureList,
  BookingHistoryList,
  BookingListResponse,
} from '@common/interfaces/grpc/booking/v1/booking';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';

import { AuditHistoryFixture } from '@bff/test/audit-history-fixture';
import { createBookingDelivery } from '@bff/test/fixtures/booking-audit.fixture';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';

jest.mock(
  '@common/audit-delivery/topics',
  () => jest.requireActual('@bff/test/audit-kafka-fixture').topics,
);

const mongoUri = process.env['OUTBOX_TEST_MONGODB_URL'] ?? '';
const testAudit = mongoUri ? it : it.skip;

describePostgres('manual confirmation over BFF HTTP and Booking gRPC', () => {
  const fixture = bookingFixture();
  const { postgres, body, create, departure } = fixture;
  let base: string;
  let now = new Date('2029-12-01T03:00:00.000Z');

  beforeAll(async () => {
    await fixture.initialize();

    base = await fixture.start({
      now: () => now,
      permissions: (request) => [
        'booking.cancel',
        ...(request.get('x-test-no-ui') ? [] : ['UI:dashboard/bookings']),
        ...(request.get('x-test-no-read') ? [] : ['booking.get_all']),
        ...(request.get('x-test-read-only') ? [] : ['booking.create']),
        ...(request.get('x-test-no-confirm') ? [] : ['booking.confirm']),
        ...(request.get('x-test-no-update') ? [] : ['booking.update']),
      ],
      runExpiryWorker: true,
    });
  }, 20_000);

  afterAll(fixture.close, 20_000);

  async function read<TResult = BookingListResponse>(path = '') {
    const response = await fetch(`${base}/bookings${path}`);

    expect(response.status).toBe(200);

    return response.json() as Promise<TResult>;
  }

  it('confirms a closed trip once, retains occupied seats and records the actor, time and note', async () => {
    const trip = await departure();
    const saved = (await (
      await create({ ...body, departureId: trip })
    ).json()) as Booking;

    await postgres.query(
      "UPDATE departures SET status = 'closed' WHERE id = $1",
      [trip],
    );

    const confirm = () =>
      fetch(`${base}/bookings/${saved.id}/confirm?locale=en`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-test-actor': 'confirm-staff',
        },
        body: JSON.stringify({ note: 'Agreed by phone' }),
      });
    now = new Date('2029-12-01T03:01:00.000Z');

    const response = await confirm();

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      status: 'confirmed',
      confirmedBy: 'confirm-staff',
      confirmedAt: now.toISOString(),
      confirmationNote: 'Agreed by phone',
    });
    expect((await confirm()).status).toBe(409);

    const history = await read<BookingHistoryList>(`/${saved.id}/history`);

    expect(history.items.map((item) => item.action)).toEqual([
      'created',
      'confirmed',
    ]);
    expect(JSON.parse(history.items[1].beforeJson ?? 'null')).toMatchObject({
      status: 'pending',
    });

    await postgres.query(
      "UPDATE departures SET status = 'open' WHERE id = $1",
      [trip],
    );

    const held = await create({
      ...body,
      departureId: trip,
      adultCount: 3,
      childCount: 0,
      infantCount: 0,
    });

    expect(held.status).toBe(201);
    expect(
      (await read<BookingDepartureList>('/departures')).items.find(
        (item) => item.id === trip,
      ),
    ).toMatchObject({ confirmedSeats: 4, heldSeats: 3, remainingSeats: 3 });
  });
  it('requires create and confirm permission for same-day bookings and saves them already confirmed', async () => {
    const trip = await departure(10, '2029-12-01');
    const input = { ...body, departureId: trip };

    expect((await create(input, { 'x-test-no-confirm': 'true' })).status).toBe(
      403,
    );
    expect((await create(input, { 'x-test-read-only': 'true' })).status).toBe(
      403,
    );
    expect(
      (await read()).items.filter((item) => item.departureId === trip),
    ).toHaveLength(0);

    const response = await create(input);

    expect(response.status).toBe(201);

    const saved = (await response.json()) as Booking;

    expect(saved).toMatchObject({
      status: 'confirmed',
      confirmedBy: 'booking-staff',
      confirmedAt: now.toISOString(),
    });
    expect(
      (await read<BookingDepartureList>('/departures')).items.find(
        (item) => item.id === trip,
      ),
    ).toMatchObject({ heldSeats: 0, confirmedSeats: 4, remainingSeats: 6 });
  });
  it('rejects missing permission, expiration and changes after departure while preserving confirmed statistics', async () => {
    const trip = await departure(30);
    const response = await create({
      ...body,
      departureId: trip,
      adultCount: 20,
      childCount: 0,
      infantCount: 0,
      holdExpiresAt: '2029-12-01T04:00:00Z',
    });
    const saved = (await response.json()) as Booking;
    const confirm = (headers: Record<string, string> = {}) =>
      fetch(`${base}/bookings/${saved.id}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: '{}',
      });

    expect((await confirm({ 'x-test-no-confirm': 'true' })).status).toBe(403);
    expect(await read<Booking>(`/${saved.id}`)).toMatchObject({
      status: 'pending',
    });

    const results = await Promise.all([confirm(), confirm()]);

    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);

    now = new Date('2030-01-13T03:00:00Z');

    expect((await confirm()).status).toBe(409);
    expect(await read<Booking>(`/${saved.id}`)).toMatchObject({
      status: 'confirmed',
      adultCount: 20,
    });
    expect(
      (await read<BookingHistoryList>(`/${saved.id}/history`)).items.filter(
        (item) => item.action === 'confirmed',
      ),
    ).toHaveLength(1);

    now = new Date('2029-12-01T03:00:00Z');

    const expired = (await (
      await create({
        ...body,
        departureId: trip,
        holdExpiresAt: '2029-12-01T04:00:00Z',
      })
    ).json()) as Booking;

    now = new Date('2029-12-01T04:00:00Z');

    expect(
      (
        await fetch(`${base}/bookings/${expired.id}/confirm`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        })
      ).status,
    ).toBe(409);
    expect(await read<Booking>(`/${expired.id}`)).toMatchObject({
      status: 'cancelled',
    });
    expect(
      (await read<BookingDepartureList>('/departures')).items.find(
        (item) => item.id === trip,
      ),
    ).toMatchObject({ confirmedSeats: 20, heldSeats: 0, remainingSeats: 10 });
  });
  it('filters strictly below two hours and replaces the hold within the Vietnam cutoff', async () => {
    now = new Date('2029-12-19T13:00:00Z');
    const trip = await departure(10, '2029-12-20');
    const saved = (await (
      await create({
        ...body,
        departureId: trip,
        holdExpiresAt: '2029-12-19T15:00:00Z',
      })
    ).json()) as Booking;
    const extend = (
      holdExpiresAt?: string,
      headers: Record<string, string> = {},
    ) =>
      fetch(`${base}/bookings/${saved.id}/extend-hold`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ holdExpiresAt }),
      });

    expect(
      (await read(`?status=expiring&departureId=${trip}`)).items,
    ).toHaveLength(0);
    now = new Date('2029-12-19T13:01:00Z');
    expect(
      (await read(`?status=expiring&departureId=${trip}`)).items.map(
        (item) => item.id,
      ),
    ).toEqual([saved.id]);
    expect(
      (await extend('2029-12-19T16:59:00Z', { 'x-test-no-update': 'true' }))
        .status,
    ).toBe(403);
    const timezoneError =
      'holdExpiresAt must match /(Z|[+-]\\d{2}:\\d{2})$/ regular expression';
    const missingHold = await extend();
    const missingTimezone = await extend('2029-12-19T16:59:00');

    expect(missingHold.status).toBe(400);
    expect(await missingHold.json()).toMatchObject({
      message: [
        timezoneError,
        'holdExpiresAt must be a valid ISO 8601 date string',
      ],
    });
    expect(missingTimezone.status).toBe(400);
    expect(await missingTimezone.json()).toMatchObject({
      message: [timezoneError],
    });

    for (const holdExpiresAt of [saved.holdExpiresAt, '2029-12-19T16:59:01Z']) {
      const response = await extend(holdExpiresAt);

      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({
        message: 'BOOKING_HOLD_INVALID',
      });
    }

    expect(await read<Booking>(`/${saved.id}`)).toMatchObject({
      holdExpiresAt: saved.holdExpiresAt,
    });
    expect((await extend('2029-12-19T23:59:00+07:00')).status).toBe(201);
    now = new Date('2029-12-19T15:00:00Z');
    expect(await read<Booking>(`/${saved.id}`)).toMatchObject({
      status: 'pending',
      holdExpiresAt: '2029-12-19T16:59:00.000Z',
    });
    now = new Date('2029-12-19T16:59:00Z');
    expect((await extend('2029-12-19T16:59:00Z')).status).toBe(409);
    expect(await read<Booking>(`/${saved.id}`)).toMatchObject({
      status: 'cancelled',
    });
    const history = await read<BookingHistoryList>(`/${saved.id}/history`);
    expect(history.items.map((item) => item.action)).toEqual([
      'created',
      'hold_extended',
      'expired',
    ]);
    expect(history.items[2].actorUserId).toBe('system');
    expect(JSON.parse(history.items[2].afterJson)).toMatchObject({
      cancellationReason: 'hold_expired',
    });
    expect(
      (await read<BookingHistoryList>(`/${saved.id}/history`)).items,
    ).toHaveLength(3);
  });

  it('expires without dashboard requests and preserves bookings confirmed before the deadline', async () => {
    now = new Date('2029-12-01T03:00:00Z');

    const trip = await departure(10);
    const input = {
      ...body,
      departureId: trip,
      holdExpiresAt: '2029-12-01T04:00:00Z',
    };
    const held = (await (await create(input)).json()) as Booking;
    const confirmed = (await (await create(input)).json()) as Booking;

    now = new Date('2029-12-01T03:59:59Z');

    expect(
      (
        await fetch(`${base}/bookings/${confirmed.id}/confirm`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        })
      ).status,
    ).toBe(201);

    now = new Date('2029-12-01T04:00:00Z');

    await new Promise((resolve) => setTimeout(resolve, 1200));

    now = new Date('2029-12-01T03:30:00Z');

    expect(await read<Booking>(`/${held.id}`)).toMatchObject({
      status: 'cancelled',
      cancellationReason: 'hold_expired',
    });
    expect(await read<Booking>(`/${confirmed.id}`)).toMatchObject({
      status: 'confirmed',
    });
    expect(
      (await read<BookingDepartureList>('/departures')).items.find(
        (item) => item.id === trip,
      ),
    ).toMatchObject({ heldSeats: 0, confirmedSeats: 4, remainingSeats: 6 });
    expect(
      (await read<BookingHistoryList>(`/${held.id}/history`)).items.map(
        (item) => item.action,
      ),
    ).toEqual(['created', 'expired']);
    expect(
      (await read<BookingHistoryList>(`/${held.id}/history`)).items.filter(
        (item) => item.actorUserId === 'system',
      ),
    ).toHaveLength(1);
  });

  it('records one system cancellation when a staff request races expiry', async () => {
    now = new Date('2029-12-01T03:00:00Z');
    const input = {
      ...body,
      departureId: await departure(),
      holdExpiresAt: '2029-12-01T04:00:00.000Z',
    };
    const saved = (await (await create(input)).json()) as Booking;

    now = new Date(input.holdExpiresAt);
    const [response] = await Promise.all([
      fetch(`${base}/bookings/${saved.id}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      }),
      fixture.expire(),
    ]);
    await fixture.expire();

    expect(response.status).toBe(409);
    const rows = await postgres.query(
      "SELECT event FROM audit_outbox WHERE event->'target'->>'id'=$1 AND event->>'action' <> 'booking.create'",
      [saved.id],
    );
    expect(rows).toMatchObject([
      {
        event: {
          actor: { type: 'system' },
          action: 'booking.expire',
          occurredAt: now.toISOString(),
          target: { type: 'booking', id: saved.id, code: saved.code },
          changes: {
            details: {
              fields: [
                { name: 'status', before: 'pending', after: 'cancelled' },
                { name: 'cancellationReason', after: 'hold_expired' },
              ],
            },
          },
        },
      },
    ]);
  });
  testAudit(
    'exposes only committed status changes and safe hold details by booking code',
    async () => {
      now = new Date('2029-12-01T03:00:00Z');
      const input = {
        ...body,
        departureId: await departure(20),
        holdExpiresAt: '2029-12-01T04:00:00.000Z',
      };
      const saved = (await (await create(input)).json()) as Booking;
      const extendUntil = '2029-12-01T05:00:00.000Z';
      const post = (
        id: string,
        path: string,
        data: Record<string, string>,
        processId: string,
      ) =>
        fetch(`${base}/bookings/${id}/${path}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-test-process': processId,
            'x-test-actor': 'status-staff',
          },
          body: JSON.stringify(data),
        });
      const extension = randomUUID();
      const confirmation = randomUUID();
      const cancellation = randomUUID();

      now = new Date('2029-12-01T03:10:00Z');
      expect(
        (
          await post(
            saved.id,
            'extend-hold',
            { holdExpiresAt: extendUntil },
            extension,
          )
        ).status,
      ).toBe(201);
      now = new Date('2029-12-01T03:20:00Z');
      expect(
        (
          await post(
            saved.id,
            'confirm',
            { note: 'private confirmation' },
            confirmation,
          )
        ).status,
      ).toBe(201);
      expect((await post(saved.id, 'confirm', {}, randomUUID())).status).toBe(
        409,
      );
      now = new Date('2029-12-01T03:30:00Z');
      expect(
        (
          await post(
            saved.id,
            'cancel',
            { reason: 'other', note: 'private cancellation' },
            cancellation,
          )
        ).status,
      ).toBe(201);

      const overdue = (await (await create(input)).json()) as Booking;

      now = new Date(input.holdExpiresAt);
      expect(
        (
          await post(
            overdue.id,
            'extend-hold',
            { holdExpiresAt: extendUntil },
            randomUUID(),
          )
        ).status,
      ).toBe(409);

      const pending = await postgres.query(
        "SELECT event FROM audit_outbox WHERE event->'target'->>'id'=$1",
        [saved.id],
      );
      expect(pending).toHaveLength(4);
      expect(JSON.stringify(pending)).not.toMatch(/private|an@example/);

      const history = new AuditHistoryFixture(mongoUri);
      const delivery = await createBookingDelivery(postgres);

      try {
        await history.start();
        await delivery.init();
        await waitForKafka(
          async () =>
            (await postgres.query('SELECT event_id FROM audit_outbox'))
              .length === 0,
          30000,
        );

        const expired = await history.events(overdue.code);
        expect(expired).toMatchObject([
          {
            action: 'booking.expire',
            actor: { type: 'system' },
            target: { id: overdue.id, code: overdue.code },
          },
          { action: 'booking.create' },
        ]);

        const events = await history.events(saved.code);
        expect(events).toHaveLength(4);
        const staff = { type: 'staff', userId: 'status-staff' };
        const target = { type: 'booking', id: saved.id, code: saved.code };
        expect(events).toMatchObject([
          {
            action: 'booking.cancel',
            processId: cancellation,
            actor: staff,
            target,
            changes: {
              details: {
                fields: [
                  { name: 'status', before: 'confirmed', after: 'cancelled' },
                ],
              },
            },
          },
          {
            action: 'booking.confirm',
            processId: confirmation,
            actor: staff,
            target,
            changes: {
              details: {
                fields: [
                  { name: 'status', before: 'pending', after: 'confirmed' },
                ],
              },
            },
          },
          {
            action: 'booking.extendHold',
            processId: extension,
            actor: staff,
            target,
            changes: {
              details: {
                fields: [
                  {
                    name: 'holdExpiresAt',
                    before: input.holdExpiresAt,
                    after: extendUntil,
                  },
                ],
              },
            },
          },
          { action: 'booking.create' },
        ]);
        expect(JSON.stringify(events)).not.toMatch(/private|an@example/);
      } finally {
        await delivery.close();
        await history.close();
      }
    },
    60000,
  );
});

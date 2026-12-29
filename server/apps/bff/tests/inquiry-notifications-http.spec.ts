import { randomUUID } from 'node:crypto';

import { getRepositoryToken } from '@nestjs/typeorm';
import { Redis } from 'ioredis';
import { of } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { RedisProvider } from '@common/configuration/redis.config';
import { InquiryEntity } from '@common/entities/inquiry.entity';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';
import { InquiryController as InquiryHttpController } from '@bff/inquiry/controllers/inquiry.controller';
import { InquiryCooldownService } from '@bff/inquiry/services/inquiry-cooldown.service';
import { NotificationEventsController } from '@bff/notification/controllers/notification-events.controller';
import { NotificationEventsService } from '@bff/notification/services/notification-events.service';
import { bookingFixture } from '@bff/test/fixtures/booking.fixture';
import {
  describeNotifications,
  notificationFixture,
} from '@bff/test/fixtures/notification.fixture';
import { InquiryController } from '@booking/inquiry/controllers/inquiry.controller';
import { InquiryRepository } from '@booking/inquiry/repositories/inquiry.repository';
import { InquiryFollowUpService } from '@booking/inquiry/services/inquiry-follow-up.service';
import { InquiryService } from '@booking/inquiry/services/inquiry.service';
import { bookingInquiryMigrations } from '@booking/test/booking-migrations';

describeNotifications('consultation inquiries delivered to staff', () => {
  const booking = bookingFixture({
    entities: [InquiryEntity],
    migrations: bookingInquiryMigrations,
  });
  const read = ['UI:dashboard/inquiries', 'inquiry.get_all'];
  const handle = [...read, 'inquiry.update'];
  const staff = new Map([
    ['a', handle],
    ['b', handle],
    ['admin', read],
    ['viewer', read],
    ['missing-page', ['inquiry.get_all', 'inquiry.update']],
  ]);
  const identity = {
    getService: () => ({
      listStaffPermissions: ({ userId }: { userId?: string }) =>
        of({
          items: [...staff]
            .filter(([id]) => !userId || userId === id)
            .map(([userId, permissions]) => ({ userId, permissions })),
        }),
      listInquiryOwners: ({ userId }: { userId: string }) =>
        of({
          items: [{ userId, name: userId }],
        }),
    }),
  };
  const retention = new Date();
  const inbox = notificationFixture(identity, {
    now: () => retention,
    days: 1,
  });
  const redis = new Redis(
    process.env['BOOKING_TEST_REDIS_URL'] ?? 'redis://127.0.0.1:6379',
    {
      keyPrefix: randomUUID(),
      lazyConnect: true,
    },
  );
  const publisher = redis.duplicate({
    keyPrefix: '',
    enableOfflineQueue: false,
  });
  const subscriber = redis.duplicate({
    keyPrefix: '',
    autoResubscribe: false,
    enableOfflineQueue: false,
  });
  let base: string;
  const streams: AbortController[] = [];

  async function events(userId: string) {
    const controller = new AbortController();
    streams.push(controller);
    const response = await fetch(base + '/notifications/events?userId=a', {
      headers: { 'x-test-actor': userId },
      signal: controller.signal,
    });
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    let body = '';

    if (!response.body) {
      throw new Error('Missing notification event stream');
    }

    void response.body
      .pipeThrough(new TextDecoderStream())
      .pipeTo(
        new WritableStream({
          write(chunk: string) {
            body += chunk;
          },
        }),
      )
      .catch(() => undefined);
    await waitForKafka(() => body.includes('event: ready'));

    return () => body;
  }

  afterEach(() => {
    for (const stream of streams.splice(0)) {
      stream.abort();
    }
  });

  let now = new Date('2035-04-01T00:59:59.000Z');

  beforeAll(async () => {
    await booking.initialize();
    const http = await inbox.initialize();
    const provider = {
      provide: GRPC_SERVICES.IDENTITY_SERVICE,
      useValue: identity,
    };

    base = await booking.start({
      now: () => now,
      permissions: (request) => [
        ...(staff.get(request.get('x-test-actor') ?? '') ?? []),
        'inquiry.create',
      ],
      rpc: {
        controllers: [InquiryController],
        providers: [
          InquiryService,
          InquiryFollowUpService,
          InquiryRepository,
          provider,
          {
            provide: getRepositoryToken(InquiryEntity),
            useValue: booking.postgres.getRepository(InquiryEntity),
          },
        ],
      },
      http: {
        controllers: [
          ...http.controllers,
          InquiryHttpController,
          NotificationEventsController,
        ],
        providers: [
          ...http.providers,
          provider,
          InquiryCooldownService,
          NotificationEventsService,
          {
            provide: RedisProvider,
            useValue: {
              createClient: (options?: object) =>
                options ? subscriber : redis,
            },
          },
        ],
      },
    });
    await inbox.serve(booking.client, publisher);
    await publisher.connect();
    await inbox.publishFrom(booking.postgres);
  }, 30000);

  afterAll(async () => {
    publisher.disconnect();
    subscriber.disconnect();
    redis.disconnect();
    await inbox.close();
    await booking.close();
  }, 20000);

  it('rejects expired sessions and ends an active stream at session expiry', async () => {
    const stream = (ttl: number) =>
      fetch(base + '/notifications/events', {
        headers: { 'x-test-actor': 'a', 'x-test-ttl': String(ttl) },
        signal: AbortSignal.timeout(5000),
      });
    expect((await stream(-1)).status).toBe(401);
    const body = await (await stream(350)).text();
    expect(body).toContain('event: ready');
  });

  it('signals a publisher outage even while the subscriber is connected', async () => {
    const stream = await events('a');
    const start = stream().length;
    publisher.disconnect();

    try {
      await waitForKafka(
        () => stream().slice(start).includes('event: unavailable'),
        15000,
      );
    } finally {
      await publisher.connect();
    }

    await waitForKafka(() => stream().slice(start).includes('event: ready'));
  }, 25000);

  it('delivers public submissions once to handlers and checks current access on read', async () => {
    const [own, other, viewer] = await Promise.all(
      ['a', 'b', 'viewer'].map(events),
    );
    const key = randomUUID();
    const submit = () =>
      fetch(base + '/inquiries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': key,
          'x-test-unauthenticated': 'true',
        },
        body: JSON.stringify({
          name: 'Contact',
          email: 'contact@example.test',
        }),
      });
    const response = await submit();
    expect(response.status).toBe(201);
    const { id } = (await response.json()) as { id: string };
    expect(await (await submit()).json()).toEqual({ id });
    const { items } = await inbox.waitForCount(base, 'a', 1);
    await waitForKafka(
      () => own().includes(items[0].id) && other().includes(items[0].id),
    );
    expect(viewer()).not.toContain('event: notifications-changed');
    expect(own()).not.toContain('Contact');
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      type: 'INQUIRY_CREATED',
      target: { kind: 'INQUIRY', id },
      data: { name: 'Contact' },
    });

    for (const userId of ['admin', 'viewer', 'missing-page']) {
      expect((await inbox.list(base, userId)).total).toBe(0);
      expect((await inbox.markRead(base, userId, items[0].id)).status).toBe(
        404,
      );
    }

    expect(await (await inbox.markRead(base, 'a', items[0].id)).json()).toEqual(
      { unreadCount: 0 },
    );
    expect((await inbox.list(base, 'b')).unreadCount).toBe(1);

    const remove = (actor: string) =>
      fetch(base + '/notifications/' + items[0].id, {
        method: 'DELETE',
        headers: { 'x-test-actor': actor },
      });
    expect((await remove('viewer')).status).toBe(404);
    expect((await remove('a')).status).toBe(200);
    await waitForKafka(
      () => own().split('event: notifications-changed').length === 4,
    );
    expect(other().split('event: notifications-changed')).toHaveLength(2);
    expect((await inbox.list(base, 'a')).total).toBe(0);
    expect((await inbox.list(base, 'b')).unreadCount).toBe(1);

    const detail = () =>
      fetch(base + '/inquiries/' + id, { headers: { 'x-test-actor': 'b' } });
    expect((await detail()).status).toBe(200);
    staff.set('b', []);

    try {
      expect(
        await inbox.list(base, 'b', {
          status: 'unread',
          type: 'INQUIRY_CREATED',
        }),
      ).toEqual({
        items: [],
        total: 0,
        unreadCount: 0,
      });
      expect((await inbox.markRead(base, 'b', items[0].id)).status).toBe(404);
      expect((await detail()).status).toBe(403);
    } finally {
      staff.set('b', handle);
    }
  }, 25000);

  it('prefers the eligible owner and falls back to handlers except the creator', async () => {
    const stream = await events('coordinator');
    subscriber.disconnect();
    await waitForKafka(() => stream().includes('event: unavailable'));
    staff.set('coordinator', handle);
    staff.set('colleague', handle);
    staff.set('creator', handle);
    const create = (ownerUserId: string) => managed('creator', { ownerUserId });

    const assigned = await create('coordinator');
    const direct = await inbox.waitForCount(base, 'coordinator', 1);
    await subscriber.connect();
    await waitForKafka(() => stream().split('event: ready').length === 3);
    expect(stream()).not.toContain('event: notifications-changed');
    expect(direct.items[0].target?.id).toBe(assigned);
    expect((await inbox.list(base, 'colleague')).total).toBe(0);

    const fallback = await create('viewer');
    const shared = await inbox.waitForCount(base, 'colleague', 1);
    expect(shared.items[0].target?.id).toBe(fallback);
    expect((await inbox.list(base, 'coordinator')).total).toBe(2);
    expect((await inbox.list(base, 'creator')).total).toBe(0);
    expect((await inbox.list(base, 'viewer')).total).toBe(0);
  }, 40000);

  async function managed(actor: string, fields: object) {
    const response = await fetch(base + '/inquiries/manage', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': randomUUID(),
        'x-test-actor': actor,
      },
      body: JSON.stringify({
        name: 'Contact',
        email: 'contact@example.test',
        ...fields,
      }),
    });
    expect(response.status).toBe(201);

    return ((await response.json()) as { id: string }).id;
  }

  async function update(actor: string, id: string, fields: object) {
    const response = await fetch(base + '/inquiries/' + id, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-test-actor': actor },
      body: JSON.stringify(fields),
    });

    expect(response.status).toBe(200);
  }

  it('transfers existing work once, even across bulk changes and self-assignment', async () => {
    const prior = await events('first');
    const next = await events('second');
    staff.set('lead', handle);
    staff.set('first', handle);
    staff.set('second', handle);

    const id = await managed('lead', { ownerUserId: 'lead' });
    const other = await managed('lead', { ownerUserId: 'lead' });
    await update('lead', id, { ownerUserId: 'first' });
    const first = await inbox.waitForCount(base, 'first', 1);
    expect(first.items[0]).toMatchObject({
      type: 'INQUIRY_ASSIGNED',
      target: { kind: 'INQUIRY', id },
    });
    await update('lead', id, { ownerUserId: 'first' });
    await update('lead', 'bulk', { ids: [other, id], ownerUserId: 'second' });

    const second = await inbox.waitForCount(base, 'second', 2);
    expect(second.items.map((item) => item.target?.id).sort()).toEqual(
      [other, id].sort(),
    );
    const previous = await inbox.list(base, 'first');
    await waitForKafka(
      () => prior().split('event: notifications-changed').length === 3,
    );
    expect(prior().split('createdId')).toHaveLength(2);
    expect(previous).toMatchObject({
      total: 1,
      unreadCount: 0,
      items: [{ data: { workStatus: 'TRANSFERRED' } }],
    });
    expect((await inbox.list(base, 'lead')).total).toBe(0);

    await update('lead', 'bulk', { ids: [id, other], status: 'closed' });
    const closed = await inbox.waitForCount(base, 'second', 0);
    await waitForKafka(
      () => next().split('event: notifications-changed').length === 5,
    );
    expect(next().split('createdId')).toHaveLength(3);
    const removeRead = await fetch(base + '/notifications/read', {
      method: 'DELETE',
      headers: { 'x-test-actor': 'second' },
    });
    expect(removeRead.status).toBe(200);
    await waitForKafka(
      () => next().split('event: notifications-changed').length === 6,
    );
    expect(closed.total).toBe(2);

    for (const item of closed.items) {
      expect(item.data).toMatchObject({
        workStatus: 'PROCESSED',
        workChangedBy: 'lead',
        workChangedAt: expect.any(String),
      });
    }
  }, 40000);

  it('reminds once from 08:00 Vietnam time, honoring schedule changes, closure, and loss of access', async () => {
    staff.set('planner', handle);
    staff.set('specialist', handle);
    staff.set('substitute', handle);
    staff.set('retired', handle);

    const followUp = '2035-04-01';
    const due = await managed('specialist', {
      ownerUserId: 'specialist',
      followUp,
    });
    const moved = await managed('planner', {
      ownerUserId: 'planner',
      followUp,
    });
    const closed = await managed('planner', {
      ownerUserId: 'planner',
      followUp,
    });
    const fallback = await managed('planner', {
      ownerUserId: 'retired',
      followUp,
    });
    await inbox.waitForCount(base, 'retired', 1);
    staff.delete('retired');
    await update('planner', moved, { followUp: '2035-04-02' });
    await update('planner', closed, { status: 'closed' });
    expect((await inbox.list(base, 'specialist')).total).toBe(0);

    now = new Date('2035-04-01T01:00:00.000Z');
    const { items } = await inbox.waitForCount(base, 'specialist', 2);
    expect(items.map((item) => item.target?.id).sort()).toEqual(
      [due, fallback].sort(),
    );
    expect(items.every((item) => item.type === 'INQUIRY_FOLLOW_UP')).toBe(true);
    const other = await inbox.list(base, 'substitute');
    expect(other).toMatchObject({
      total: 1,
      items: [{ target: { id: fallback } }],
    });
    expect((await inbox.list(base, 'retired')).total).toBe(0);

    now = new Date('2035-04-01T10:00:00.000Z');
    await update('planner', fallback, { status: 'closed' });
    const finished = await inbox.waitForCount(base, 'substitute', 0);
    expect(finished).toMatchObject({
      total: 1,
      items: [{ data: { workStatus: 'PROCESSED' } }],
    });
    expect((await inbox.list(base, 'specialist')).unreadCount).toBe(1);

    now = new Date('2035-04-02T01:00:00.000Z');
    const tomorrow = await inbox.waitForCount(base, 'planner', 1);
    expect(tomorrow.items[0].target?.id).toBe(moved);
    expect((await inbox.list(base, 'specialist')).total).toBe(2);
  }, 50000);

  it('saves personal preferences while keeping direct assignments mandatory and prior history intact', async () => {
    staff.set('opted', handle);
    staff.set('observer', handle);
    staff.set('dispatcher', handle);
    const preferences = (actor: string, body?: object) =>
      fetch(base + '/notifications/preferences', {
        method: body ? 'PUT' : 'GET',
        headers: { 'Content-Type': 'application/json', 'x-test-actor': actor },
        body: JSON.stringify(body),
      });
    const defaults = {
      toast: true,
      sound: false,
      newInquiries: true,
      newBookings: true,
      reminders: true,
    };
    const custom = {
      toast: false,
      sound: true,
      newInquiries: false,
      newBookings: false,
      reminders: false,
    };
    expect(await (await preferences('opted')).json()).toEqual(defaults);
    const history = await managed('dispatcher', {});
    const first = await inbox.waitForCount(base, 'opted', 1);
    expect(first.items[0].target?.id).toBe(history);

    expect(
      (
        await preferences('opted', {
          ...custom,
          userId: 'observer',
          assignments: false,
        })
      ).status,
    ).toBe(400);
    expect((await preferences('opted', custom)).status).toBe(200);
    expect(await (await preferences('opted')).json()).toEqual(custom);
    expect(await (await preferences('observer')).json()).toEqual(defaults);
    const id = await managed('dispatcher', {});
    await inbox.waitForCount(base, 'observer', 2);
    expect(await inbox.list(base, 'opted')).toEqual(first);
    await update('dispatcher', id, { ownerUserId: 'opted' });
    const assigned = await inbox.waitForCount(base, 'opted', 2);
    expect(assigned.items[0]).toMatchObject({
      type: 'INQUIRY_ASSIGNED',
      target: { id },
    });

    await preferences('opted', defaults);
    const next = await managed('dispatcher', {});
    expect(
      (await inbox.waitForCount(base, 'opted', 3)).items[0].target?.id,
    ).toBe(next);
  }, 40000);

  it('keeps the latest owner when a failed assignment arrives after reassignment', async () => {
    staff.set('manager', handle);
    staff.set('former', handle);
    staff.set('skipped', handle);
    staff.set('current', handle);

    const id = await managed('manager', { ownerUserId: 'former' });
    await inbox.waitForCount(base, 'former', 1);

    const replay = await inbox.serveDuringOutage(() =>
      update('manager', id, { ownerUserId: 'skipped' }),
    );
    await update('manager', id, { ownerUserId: 'current' });
    const current = await inbox.waitForCount(base, 'current', 1);
    const previous = await inbox.list(base, 'former');
    expect(previous).toMatchObject({
      total: 1,
      unreadCount: 0,
      items: [{ data: { workStatus: 'TRANSFERRED' } }],
    });

    await replay();
    expect(await inbox.list(base, 'current')).toEqual(current);
    expect(await inbox.list(base, 'former')).toEqual(previous);
    expect((await inbox.list(base, 'skipped')).total).toBe(0);

    retention.setTime(Date.parse(current.items[0].occurredAt) + 86400001);
    await inbox.waitForCount(base, 'current', 0);
    await replay();
    expect((await inbox.list(base, 'skipped')).total).toBe(0);
    expect((await inbox.list(base, 'current')).total).toBe(0);
  }, 60000);
});

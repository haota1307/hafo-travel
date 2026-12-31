import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer, type AddressInfo } from 'node:net';

import {
  type INestApplication,
  type INestMicroservice,
  ValidationPipe,
} from '@nestjs/common';
import { ClientGrpcProxy } from '@nestjs/microservices';
import { MongooseModule } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { createConnection, type Connection } from 'mongoose';

import { AuditOutboxDestination } from '@common/schemas/audit-outbox.schema';
import { UserDestination } from '@common/schemas/user.schema';
import { RoleDestination } from '@common/schemas/role.schema';
import { AuditOutboxService } from '@identity/audit-outbox/services/audit-outbox.service';
import { AuditOutboxRepository } from '@identity/audit-outbox/repositories/audit-outbox.repository';
import { AuditModule } from '@audit/audit.module';
import { AuditController } from '@bff/audit/controllers/audit.controller';
import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import { GrpcLoggingInterceptor } from '@common/interceptors/grpc-logging.interceptor';
import { HttpResponseInterceptor } from '@common/interceptors/http-response.interceptor';
import type { ResponseDto } from '@common/interfaces/gateway/response.interface';
import { dropOutboxTestDatabases } from '@bff/test/outbox-mongo-fixture';
import { auditKafkaModule } from '@bff/test/audit-kafka-fixture';

const mongoUri = process.env['OUTBOX_TEST_MONGODB_URL'] ?? '';
const describeWithMongo = mongoUri ? describe : describe.skip;

async function freePort() {
  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  const { port } = server.address() as AddressInfo;
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });

  return port;
}

describeWithMongo('System audit history through BFF', () => {
  let connection: Connection;
  let audit: INestMicroservice;
  let auditClient: ClientGrpcProxy;
  let bff: INestApplication;
  const auditDbName = 'audit_outbox_test_' + randomUUID();
  beforeAll(async () => {
    connection = await createConnection(mongoUri, {
      dbName: auditDbName,
    }).asPromise();
    const endpoint = { host: '127.0.0.1', port: await freePort() };
    const auditOptions = grpcOptions(GRPC_SERVICES.AUDIT_SERVICE, endpoint);
    const auditModule = await Test.createTestingModule({
      imports: [
        auditKafkaModule('audit', false),
        MongooseModule.forRoot(mongoUri, { dbName: auditDbName }),
        AuditModule,
      ],
    }).compile();
    audit = auditModule.createNestMicroservice({
      ...auditOptions,
      logger: false,
    });
    audit.useGlobalInterceptors(new GrpcLoggingInterceptor());
    await audit.listen();

    auditClient = new ClientGrpcProxy(auditOptions.options);
    const bffModule = await Test.createTestingModule({
      controllers: [AuditController],
      providers: [
        { provide: GRPC_SERVICES.AUDIT_SERVICE, useValue: auditClient },
      ],
    }).compile();
    bff = bffModule.createNestApplication({ logger: false });
    bff.setGlobalPrefix('api');
    bff.useGlobalPipes(new ValidationPipe({ transform: true }));
    bff.useGlobalInterceptors(new HttpResponseInterceptor());
    await bff.listen(0, '127.0.0.1');
  }, 30000);

  afterAll(async () => {
    await bff?.close();
    auditClient?.close();
    await audit?.close();
    await connection?.close();
    await dropOutboxTestDatabases(mongoUri, [auditDbName]);
  });

  async function list(query: string, page = 1) {
    const response = await fetch(
      (await bff.getUrl()) +
        '/api/audit/events?page=' +
        page +
        '&limit=1&' +
        query,
    );

    assert.equal(response.status, 200);

    const { data } = (await response.json()) as ResponseDto<unknown>;

    return data;
  }

  it('records the acting account at the time of editing independently of the profile owner', async () => {
    const outbox = connection.model(
      AuditOutboxDestination.name,
      AuditOutboxDestination.schema,
    );
    const users = connection.model(
      UserDestination.name,
      UserDestination.schema,
    );
    const roles = connection.model(
      RoleDestination.name,
      RoleDestination.schema,
    );

    await Promise.all([users.init(), roles.init(), outbox.init()]);

    const { insertedId: customer } = await roles.collection.insertOne({
      name: 'client',
    });
    const { insertedId: staff } = await roles.collection.insertOne({
      name: 'operator',
    });
    const service = new AuditOutboxService(
      connection,
      new AuditOutboxRepository(outbox, users),
    );

    for (const [userId, role, type] of [
      ['customer-1', customer, 'customer'],
      ['operator-1', staff, 'staff'],
    ] as const) {
      await users.collection.insertOne({
        userId,
        fullName: 'An',
        roles: [role],
        email: userId + '@example.test',
      });

      await service.transact({ actorUserId: userId }, async () => ({
        value: true,
        event: {
          action: 'user.update',
          target: { type: 'user', id: 'customer-1' },
          changes: { userUpdated: { phoneNumberChanged: true } },
        },
      }));

      const item = await outbox
        .findOne({ 'event.actor.userId': userId })
        .lean();

      expect(item?.event.actor).toEqual({ userId, displayName: 'An', type });
      expect(item?.event.target?.id).toBe('customer-1');
    }
  });

  it('shows and searches the last known actor name as of the event without rewriting history', async () => {
    const userId = randomUUID();
    const records = connection.collection('audit_events');
    const events = ['An', 'Hào', undefined, 'Bình'].map((displayName, i) => ({
      eventId: randomUUID(),
      schemaVersion: 1,
      source: displayName ? 'identity' : 'booking',
      action: displayName ? 'user.update' : 'departure.update',
      actor: { userId, type: 'staff', ...(displayName && { displayName }) },
      target: { type: displayName ? 'user' : 'departure', id: randomUUID() },
      occurredAt: new Date(Date.UTC(2026, 10, 21, i)),
      processId: randomUUID(),
      changes: { details: { fields: [] } },
    }));

    await records.insertMany(events);

    const query =
      'actions=departure.update&from=2026-11-21T02:00:00Z&to=2026-11-21T03:00:00Z';
    const expected = {
      total: 1,
      events: [{ actor: { userId, type: 'staff', displayName: 'Hào' } }],
    };

    expect(await list(query)).toMatchObject(expected);
    expect(
      await list(query + '&search=hao&sortBy=actor&sortOrder=asc&locale=vi'),
    ).toMatchObject(expected);
    expect(await list(query + '&search=binh')).toMatchObject({ total: 0 });
    expect(await records.findOne({ eventId: events[2].eventId })).toMatchObject(
      {
        actor: { userId, type: 'staff' },
      },
    );
    expect(
      await records.countDocuments({
        eventId: events[2].eventId,
        'actor.displayName': { $exists: true },
      }),
    ).toBe(0);
  });

  it('matches Vietnamese actor names regardless of case and accents while treating search punctuation literally', async () => {
    const actor = {
      userId: randomUUID(),
      type: 'staff',
      displayName: 'Điều hành [A+B]',
    };
    const event = {
      eventId: randomUUID(),
      source: 'identity',
      schemaVersion: 1,
      action: 'user.lock',
      actor,
      target: { type: 'user', id: randomUUID() },
      occurredAt: new Date('2026-11-22T00:00:00Z'),
      processId: randomUUID(),
      changes: { userStatusChanged: { before: 'active', after: 'locked' } },
    };

    await connection.collection('audit_events').insertOne(event);

    const query = 'from=2026-11-22T00:00:00Z&to=2026-11-23T00:00:00Z&search=';

    for (const search of ['  DIEU HANH [a+b]  ', 'ĐIỀU HÀNH [A+B]']) {
      expect(await list(query + encodeURIComponent(search))).toMatchObject({
        total: 1,
        events: [
          {
            eventId: event.eventId,
            actor,
            occurredAt: '2026-11-22T00:00:00.000Z',
            changes: event.changes,
          },
        ],
      });
    }

    expect(await list(query + encodeURIComponent('Điều.*'))).toMatchObject({
      total: 0,
      events: [],
    });
  });

  it('sorts localized action labels before splitting the filtered result into pages', async () => {
    const actor = {
      userId: 'staff-1',
      type: 'staff',
      displayName: 'Điều hành',
    };
    const base = {
      source: 'identity',
      schemaVersion: 1,
      actor,
      target: { type: 'user', id: 'account-64' },
      occurredAt: new Date('2026-11-27T01:00:00Z'),
      processId: 'batch-64',
    };

    await connection.collection('audit_events').insertMany([
      {
        ...base,
        eventId: randomUUID(),
        action: 'user.lock',
        changes: { userStatusChanged: { before: 'active', after: 'locked' } },
      },
      {
        ...base,
        eventId: randomUUID(),
        action: 'user.update',
        changes: { userUpdated: { avatarChanged: true } },
      },
    ]);

    const query =
      'actorTypes=staff&modules=accounts&search=dieu&from=2026-11-27T00:00:00Z&to=2026-11-28T00:00:00Z&sortBy=action&sortOrder=asc';

    expect(await list(query + '&locale=vi')).toMatchObject({
      total: 2,
      events: [{ action: 'user.lock' }],
    });
    expect(await list(query + '&locale=vi', 2)).toMatchObject({
      total: 2,
      events: [{ action: 'user.update' }],
    });
    expect(await list(query + '&locale=en', 2)).toMatchObject({
      total: 2,
      events: [{ action: 'user.lock' }],
    });
    expect(await list(query + '&locale=en&actions=user.update')).toMatchObject({
      total: 1,
      events: [{ action: 'user.update' }],
      actionCounts: expect.arrayContaining([
        { action: 'user.update', count: 1 },
        { action: 'user.lock', count: 1 },
      ]),
    });
  });

  it('paginates nine legacy actions alongside all sources and excludes both kinds of draft', async () => {
    const operator = { userId: 'staff-19', displayName: 'Minh' };
    const staff = { ...operator, type: 'staff' };
    const role = { id: 'role-19', name: 'editor' };
    const snapshot = {
      name: role.name,
      description: 'Editor',
      permissions: [],
    };
    const version = [
      { name: 'locale', after: 'vi' },
      { name: 'version', after: '2' },
    ];
    const expired = [{ name: 'status', before: 'PENDING', after: 'EXPIRED' }];
    const legacy = (action: string, changes: object) => ({
      action,
      changes,
      source: 'identity',
      actor: operator,
      target: {
        type: action.split('.')[0],
        id: action.startsWith('role.') ? role.id : 'user-19',
      },
    });
    const current = (
      source: string,
      action: string,
      actor: object,
      fields: object[],
    ) => ({
      action,
      source,
      actor,
      changes: { details: { fields } },
      target: {
        type: action.split('.')[0],
        id: action.split('.')[0] + '-19',
        ...(action === 'booking.create' && { code: 'BK-MIX19' }),
      },
    });

    const entries = [
      legacy('role.create', { roleCreated: snapshot }),
      current('identity', 'page.draft', staff, version),
      legacy('role.update', {
        roleUpdated: { status: { before: 'active', after: 'disabled' } },
      }),
      current('booking', 'tour.draft', staff, version),
      legacy('role.delete', { roleDeleted: snapshot }),
      current('identity', 'page.publish', staff, version),
      legacy('user.create', { userCreated: role }),
      current('booking', 'tour.publish', staff, version),
      legacy('user.update', { userUpdated: { avatarChanged: true } }),
      current('booking', 'inquiry.create', { type: 'guest' }, [
        { name: 'status', after: 'new' },
      ]),
      legacy('user.assign_roles', { userRolesAssigned: { after: role } }),
      current(
        'media',
        'image.confirm',
        { type: 'customer', userId: 'customer-19' },
        [{ name: 'status', before: 'pending', after: 'ready' }],
      ),
      legacy('user.lock', {
        userStatusChanged: { before: 'active', after: 'locked' },
      }),
      current('payment', 'payment.expire', { type: 'system' }, expired),
      legacy('user.unlock', {
        userStatusChanged: { before: 'locked', after: 'active' },
      }),
      current('booking', 'booking.create', staff, [
        { name: 'status', after: 'pending' },
      ]),
      legacy('user.delete', {
        userStatusChanged: { before: 'active', after: 'deleted' },
      }),
    ].map((entry, index) => ({
      ...entry,
      eventId: randomUUID(),
      schemaVersion: 1,
      processId: 'mixed-19-' + index,
      occurredAt: new Date(Date.UTC(2026, 11, 1, 0, index)),
    }));

    await connection.collection('audit_events').insertMany(entries);

    const query =
      'from=2026-12-01T00:00:00Z&to=2026-12-02T00:00:00Z&sortBy=time&sortOrder=asc&locale=en';

    for (const [index, entry] of entries.entries()) {
      expect(await list(query, index + 1)).toMatchObject({
        total: entries.length,
        events: [
          {
            eventId: entry.eventId,
            action: entry.action,
            actor: entry.actor,
            target: entry.target,
            changes: entry.changes,
          },
        ],
      });
    }

    const published =
      query +
      '&modules=tours&modules=content&actorTypes=staff&excludeDrafts=true&search=mixed-19';

    expect(await list(published)).toMatchObject({
      total: 2,
      events: [{ action: 'page.publish' }],
      actionCounts: expect.arrayContaining([
        { action: 'tour.publish', count: 1 },
        { action: 'page.publish', count: 1 },
      ]),
    });
    expect(await list(published, 2)).toMatchObject({
      events: [{ action: 'tour.publish' }],
    });
    expect(
      await list(
        query +
          '&search=BK-MIX19&modules=bookings&actions=booking.create&actorTypes=staff',
      ),
    ).toMatchObject({ total: 1, events: [{ action: 'booking.create' }] });
    expect(
      await list(query + '&actorTypes=guest&actorTypes=customer'),
    ).toMatchObject({ total: 2, events: [{ action: 'inquiry.create' }] });
    expect(await list(query + '&actorTypes=system')).toMatchObject({
      total: 1,
      events: [
        { action: 'payment.expire', changes: { details: { fields: expired } } },
      ],
      catalog: expect.arrayContaining([
        expect.objectContaining({
          action: 'payment.expire',
          vi: 'Yêu cầu thanh toán hết hạn',
          en: 'Payment request expired',
          labels: expect.objectContaining({
            EXPIRED: { vi: 'Đã hết hạn', en: 'Expired' },
          }),
        }),
      ]),
    });
  });

  it('sorts sessions by the same names and fallback labels shown on the dashboard', async () => {
    const entries = ['Zulu', 'Alpha', 'Bravo'].map((userId, index) => {
      const displayName = ['Delta', 'Alpha'][index];

      return {
        eventId: randomUUID(),
        source: 'identity',
        schemaVersion: 1,
        action: 'session.login',
        actor: { type: 'staff', userId, displayName },
        target: { type: 'user', id: userId, displayName },
        changes: { details: { fields: [] } },
        processId: 'session-sort-' + index,
        occurredAt: new Date(Date.UTC(2026, 11, 2, 0, index)),
      };
    });

    await connection.collection('audit_events').insertMany(entries);

    for (const [field, expected] of Object.entries({
      target: ['Bravo', 'Alpha', 'Zulu'],
      actor: ['Zulu', 'Bravo', 'Alpha'],
    })) {
      const query =
        'search=session-sort&sortOrder=asc&locale=en&sortBy=' + field;

      for (const [index, id] of expected.entries()) {
        expect(await list(query, index + 1)).toMatchObject({
          total: 3,
          events: [{ target: { id } }],
        });
      }
    }
  });

  it('filters historical actors separately and matches process and target IDs', async () => {
    const base = {
      source: 'identity',
      schemaVersion: 1,
      action: 'user.update',
      target: { type: 'user', id: 'profile-17' },
      occurredAt: new Date('2026-11-29T00:00:00Z'),
      changes: { userUpdated: { phoneNumberChanged: true } },
      processId: 'process-92',
    };
    const actor = { userId: 'account-1', displayName: 'An' };

    await connection.collection('audit_events').insertMany([
      { ...base, eventId: randomUUID(), actor },
      { ...base, eventId: randomUUID(), actor: { ...actor, type: 'customer' } },
    ]);

    expect(
      await list('actorTypes=unclassified&modules=accounts&search=process-92'),
    ).toMatchObject({
      total: 1,
      actionCounts: [{ action: 'user.update', count: 1 }],
      events: [
        {
          processId: 'process-92',
          module: 'accounts',
          actor: { ...actor, type: 'unclassified' },
        },
      ],
    });
    expect(await list('actorTypes=customer&search=profile-17')).toMatchObject({
      total: 1,
      events: [{ actor: { type: 'customer' } }],
    });
    expect(await list('modules=roles&search=An')).toMatchObject({
      total: 0,
      actionCounts: [],
    });
  });
});

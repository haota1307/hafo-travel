import { randomUUID } from 'node:crypto';

import {
  type INestApplication,
  type INestMicroservice,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ClientGrpcProxy } from '@nestjs/microservices';
import { getConnectionToken, MongooseModule } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import type { RequestHandler } from 'express';
import type { Connection } from 'mongoose';

import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import { MetadataKeys } from '@common/constants/common.constants';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { PermissionGuard } from '@common/guards/permissions.guard';
import { GrpcLoggingInterceptor } from '@common/interceptors/grpc-logging.interceptor';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';

import { SiteSettingsController } from '@bff/site-settings/controllers/site-settings.controller';
import { AuditHistoryFixture, freePort } from '@bff/test/audit-history-fixture';
import { auditKafkaModule } from '@bff/test/audit-kafka-fixture';
import { dropOutboxTestDatabases } from '@bff/test/outbox-mongo-fixture';
import { AuditOutboxPublisher } from '@identity/audit-outbox/services/audit-outbox.publisher';
import { SiteSettingsModule } from '@identity/site-settings/site-settings.module';

jest.mock(
  '@common/audit-delivery/topics',
  () => jest.requireActual('@bff/test/audit-kafka-fixture').topics,
);

const mongoUri = process.env['OUTBOX_TEST_MONGODB_URL'] ?? '';
const describeAudit = mongoUri ? describe : describe.skip;

describeAudit('Website settings audit through BFF', () => {
  const dbName = `audit_outbox_test_${randomUUID()}`;
  const history = new AuditHistoryFixture(mongoUri);
  const userId = randomUUID();
  let identity: INestMicroservice;
  let client: ClientGrpcProxy;
  let connection: Connection;
  let app: INestApplication;
  let url: string;

  beforeAll(async () => {
    await history.start();
    const options = grpcOptions(GRPC_SERVICES.IDENTITY_SERVICE, {
      host: '127.0.0.1',
      port: await freePort(),
    });
    const source = await Test.createTestingModule({
      imports: [
        auditKafkaModule('identity'),
        MongooseModule.forRoot(mongoUri, { dbName }),
        SiteSettingsModule,
      ],
    })
      .overrideProvider(GRPC_SERVICES.MEDIA_SERVICE)
      .useValue({ getService: () => ({}) })
      .compile();
    identity = source.createNestMicroservice({ ...options, logger: false });
    identity.useGlobalInterceptors(new GrpcLoggingInterceptor());
    const scheduler = jest
      .spyOn(identity.get(AuditOutboxPublisher), 'onApplicationBootstrap')
      .mockImplementation(() => undefined);

    try {
      await identity.listen();
    } finally {
      scheduler.mockRestore();
    }

    connection = source.get(getConnectionToken());
    await connection
      .collection('users')
      .insertOne({ userId, fullName: 'Editor' });

    client = new ClientGrpcProxy(options.options);
    const gateway = await Test.createTestingModule({
      controllers: [SiteSettingsController],
      providers: [
        { provide: GRPC_SERVICES.IDENTITY_SERVICE, useValue: client },
      ],
    }).compile();
    app = gateway.createNestApplication({ logger: false });
    const actor: RequestHandler = (request, _response, next) => {
      Reflect.set(request, MetadataKeys.USER_DATA, {
        userId,
        permissions: request.get('x-denied')
          ? []
          : [
              PERMISSION.UI_DASHBOARD_SITE_SETTINGS,
              PERMISSION.SITE_SETTINGS_UPDATE,
            ],
      });
      Reflect.set(request, 'processId', request.get('x-process-id'));
      next();
    };
    app.use(actor);
    app.useGlobalGuards(new PermissionGuard(app.get(Reflector)));
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    await app.listen(0, '127.0.0.1');
    url = `${await app.getUrl()}/site-settings`;
  }, 40000);

  afterAll(async () => {
    await app?.close();
    client?.close();
    await identity?.close();
    await history.close();
    await dropOutboxTestDatabases(mongoUri, [dbName]);
  }, 30000);

  it('records only changed fields for each authorized save', async () => {
    const values = {
      name: 'private-name',
      taglineVi: '',
      taglineEn: '',
      phone: '',
      email: '',
      address: '',
      mapUrl: '',
      zaloUrl: '',
      facebookUrl: '',
      titleVi: '',
      titleEn: '',
      descriptionVi: '',
      descriptionEn: '',
    };
    const assistant = {
      guestDailyLimit: 10,
      guestPerMinute: 4,
      guestIpDailyLimit: 40,
      userDailyLimit: 50,
      userPerMinute: 10,
    };
    const save = (version: number, processId: string, denied = false) =>
      fetch(url, {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          'x-process-id': processId,
          ...(denied && { 'x-denied': 'true' }),
        },
        body: JSON.stringify({
          ...(version ? { assistant } : {}),
          version,
          values,
          logoMediaId: '',
          faviconMediaId: '',
          sharingImageMediaId: '',
          actorUserId: 'forged',
        }),
      });
    const first = randomUUID();
    const second = randomUUID();

    expect((await save(0, randomUUID(), true)).status).toBe(403);
    expect((await save(0, first)).status).toBe(200);
    values.email = 'private-contact@example.test';
    values.titleVi = 'private-title';
    assistant.guestDailyLimit = 0;
    expect((await save(1, randomUUID())).status).toBe(400);
    assistant.guestDailyLimit = 10;
    expect((await save(1, second)).status).toBe(200);
    expect((await save(2, randomUUID())).status).toBe(200);
    expect(await (await fetch(url)).json()).toMatchObject({
      version: 3,
      values,
    });

    expect(await (await fetch(url)).json()).not.toHaveProperty('assistant');
    expect(await (await fetch(url + '/admin')).json()).toMatchObject({
      assistant,
    });
    expect(
      (await fetch(url + '/admin', { headers: { 'x-denied': '1' } })).status,
    ).toBe(403);
    const database = connection.getClient().db(connection.name);
    const rejected = randomUUID();
    await database.command({
      collMod: 'audit_outbox',
      validator: { 'event.processId': { $ne: rejected } },
    });

    try {
      values.phone = 'private-phone';
      expect((await save(3, rejected)).status).toBeGreaterThanOrEqual(500);
      expect(await (await fetch(url)).json()).toMatchObject({
        version: 3,
        values: { phone: '' },
      });
    } finally {
      await database.command({ collMod: 'audit_outbox', validator: {} });
    }

    const pending = connection.collection('audit_outbox');
    const rows = await pending.find().toArray();
    expect(rows).toHaveLength(2);
    expect(JSON.stringify(rows)).not.toMatch(/private-|forged/);

    await waitForKafka(async () => {
      await identity.get(AuditOutboxPublisher).runDue();

      return (await pending.countDocuments()) === 0;
    }, 20000);
    expect(await history.events(second, 'settings')).toHaveLength(1);
    const events = await history.events('site-settings', 'settings');
    expect(events).toHaveLength(2);
    expect(JSON.stringify(events)).not.toMatch(/private-|forged/);
    expect(events.find((event) => event.processId === first)).toMatchObject({
      action: 'settings.update',
      actor: { type: 'staff', userId },
      target: { type: 'settings', id: 'site-settings' },
      changes: { details: { fields: [{ name: 'name' }] } },
    });
    expect(
      events.find((event) => event.processId === second)?.changes?.details
        ?.fields,
    ).toEqual([{ name: 'assistant' }, { name: 'email' }, { name: 'titleVi' }]);
  }, 30000);
});

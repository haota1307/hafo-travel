import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer, type AddressInfo } from 'node:net';

import {
  type INestApplication,
  type INestMicroservice,
  Logger,
  Module,
  ValidationPipe,
} from '@nestjs/common';
import { ClientGrpcProxy } from '@nestjs/microservices';
import { MongooseModule } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { createConnection, type Connection } from 'mongoose';

import { auditDigest } from '@common/audit-delivery/delivery';
import { KafkaService } from '@common/kafka';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';

import { AuditModule } from '@audit/audit.module';
import { AuditController } from '@bff/audit/controllers/audit.controller';
import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import { GrpcLoggingInterceptor } from '@common/interceptors/grpc-logging.interceptor';
import { HttpResponseInterceptor } from '@common/interceptors/http-response.interceptor';
import type { ResponseDto } from '@common/interfaces/gateway/response.interface';
import type {
  AuditEvent,
  ListAuditEventsResponse,
} from '@common/interfaces/grpc/audit/v1/audit';
import { AuditOutboxDestination } from '@common/schemas/audit-outbox.schema';
import { RoleDestination } from '@common/schemas/role.schema';
import { UserDestination } from '@common/schemas/user.schema';

import { AuditReceiptConsumer } from '@identity/audit-outbox/consumers/audit-receipt.consumer';
import { AuditOutboxRepository } from '@identity/audit-outbox/repositories/audit-outbox.repository';
import { AuditOutboxPublisher } from '@identity/audit-outbox/services/audit-outbox.publisher';
import {
  type AuditMutation,
  AuditOutboxService,
} from '@identity/audit-outbox/services/audit-outbox.service';

import {
  auditKafka,
  auditKafkaModule,
  createAuditTopics,
  topics,
} from '@bff/test/audit-kafka-fixture';

import { dropOutboxTestDatabases } from '@bff/test/outbox-mongo-fixture';

jest.mock(
  '@common/audit-delivery/topics',
  () => jest.requireActual('@bff/test/audit-kafka-fixture').topics,
);

const mongoUri = process.env['OUTBOX_TEST_MONGODB_URL'] ?? '';
const checkRetention = process.env['AUDIT_TEST_RETENTION'] === 'true';
const describeWithMongo = mongoUri ? describe : describe.skip;

@Module({})
class AuditTestModule {}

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

describeWithMongo('Audit delivery through the Identity outbox', () => {
  let connection: Connection;
  let secondConnection: Connection;
  let audit: INestMicroservice;
  let auditOptions: ReturnType<typeof grpcOptions>;
  let auditClient: ClientGrpcProxy;
  let bff: INestApplication;
  let writes: AuditOutboxService;
  let firstRepository: AuditOutboxRepository;
  let secondRepository: AuditOutboxRepository;

  const dbName = `audit_outbox_test_${randomUUID()}`;
  const auditDbName = `${dbName}_history`;
  const publishers: AuditOutboxPublisher[] = [];

  async function startAudit() {
    const auditModule = await Test.createTestingModule({
      imports: [
        auditKafkaModule('audit'),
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
  }

  async function startSource() {
    const identity = await auditKafka.startApp(
      [],
      {
        clientId: 'identity',
        groupId: auditKafka.groupId('identity'),
        startPosition: 'EARLIEST',
      },
      [
        {
          module: AuditTestModule,
          controllers: [AuditReceiptConsumer],
          providers: [
            { provide: AuditOutboxRepository, useValue: secondRepository },
          ],
        },
      ],
    );
    const worker = new AuditOutboxPublisher(
      identity.get(KafkaService),
      secondRepository,
    );
    publishers.push(worker);
    await worker.onModuleInit();

    return { identity, worker };
  }

  beforeAll(async () => {
    const options = { dbName, serverSelectionTimeoutMS: 5000 };
    connection = createConnection(mongoUri, options);
    secondConnection = createConnection(mongoUri, options);
    await Promise.all([connection.asPromise(), secondConnection.asPromise()]);

    const makeRepository = (database: Connection) =>
      new AuditOutboxRepository(
        database.model(
          AuditOutboxDestination.name,
          AuditOutboxDestination.schema,
        ),
        database.model(UserDestination.name, UserDestination.schema),
      );
    firstRepository = makeRepository(connection);
    secondRepository = makeRepository(secondConnection);
    writes = new AuditOutboxService(connection, firstRepository);

    await createAuditTopics(checkRetention ? 10_000 : undefined);
    const endpoint = { host: '127.0.0.1', port: await freePort() };
    auditOptions = grpcOptions(GRPC_SERVICES.AUDIT_SERVICE, endpoint);
    await startAudit();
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

  afterEach(async () => {
    await Promise.all(
      publishers.splice(0).map((publisher) => publisher.onModuleDestroy()),
    );
    jest.restoreAllMocks();
    await connection.collection('audit_outbox').deleteMany({});
  });

  afterAll(async () => {
    await bff?.close();
    auditClient?.close();
    await audit?.close();
    await auditKafka.close();
    await secondConnection?.close();

    await connection?.close();
    await dropOutboxTestDatabases(mongoUri, [dbName, auditDbName]);
  });

  function roleChanged(id: string): AuditMutation {
    return {
      action: 'role.update',
      target: { type: 'role', id },
      changes: { roleUpdated: { displayNameVi: { after: 'Điều hành' } } },
    };
  }

  async function enqueue(roleId: string) {
    const roles = connection.model(
      RoleDestination.name,
      RoleDestination.schema,
    );
    await roles.create({ _id: roleId, name: roleId });

    await writes.transact({ actorUserId: 'admin-1' }, async (session) => {
      await roles.updateOne(
        { _id: roleId },
        { $set: { displayNameVi: 'Điều hành' } },
        { session },
      );

      return { value: roleId, event: roleChanged(roleId) };
    });

    const row = await connection
      .collection('audit_outbox')
      .findOne({ 'event.target.id': roleId });
    assert(row);

    return row;
  }

  async function historyFor(id: string) {
    const response = await fetch(`${await bff.getUrl()}/api/audit/events`);
    expect(response.status).toBe(200);
    const history =
      (await response.json()) as ResponseDto<ListAuditEventsResponse>;

    return history.data?.events.filter((event) => event.target?.id === id);
  }

  async function expectOriginal(id: string, event: AuditEvent) {
    expect(await historyFor(id)).toMatchObject([
      {
        eventId: event.eventId,
        processId: event.processId,
        occurredAt: event.occurredAt,
        actor: { userId: 'admin-1' },
        changes: { roleUpdated: { displayNameVi: { after: 'Điều hành' } } },
      },
    ]);
  }

  async function waitForCommit(service: string, topic: string) {
    const [partition] = await auditKafka.admin.fetchTopicOffsets(topic);

    await waitForKafka(async () => {
      const [committed] = await auditKafka.admin.fetchOffsets({
        groupId: auditKafka.groupId(service),
        topics: [topic],
      });

      return committed.partitions[0].offset === partition.high;
    });
  }

  it('recovers a lost broker acknowledgement from the receipt on restart', async () => {
    const id = '000000000000000000000006';
    const row = await enqueue(id);
    const pending = connection.collection('audit_outbox');

    const source = await auditKafka.startApp([], {
      clientId: 'identity',
      mode: 'PRODUCER',
    });
    const kafka = source.get(KafkaService);
    const publish = kafka.publish.bind(kafka);
    jest
      .spyOn(kafka, 'publish')
      .mockImplementationOnce(async (topic, payload, options) => {
        await publish(topic, payload, options);
        throw new Error('Broker acknowledgement lost');
      });
    const worker = new AuditOutboxPublisher(kafka, firstRepository);
    await worker.onModuleInit();
    await worker.runDue();
    await worker.onModuleDestroy();
    await auditKafka.closeApp(source);
    await waitForCommit('audit', topics.auditSubmitted);
    expect(await pending.findOne({ _id: row._id })).toMatchObject({
      event: row.event,
      attempts: 1,
    });

    const restarted = await startSource();
    await waitForKafka(async () => !(await pending.findOne({ _id: row._id })));
    await expectOriginal(id, row.event);
    await auditKafka.closeApp(restarted.identity);
  }, 30_000);

  (checkRetention ? it : it.skip)(
    'recovers a role change after both services stop and Kafka expires the submission',
    async () => {
      await audit.close();
      const id = '000000000000000000000005';
      const row = await enqueue(id);
      const pending = connection.collection('audit_outbox');

      const source = await startSource();
      await source.worker.runDue();
      const topic = topics.auditSubmitted;
      const [sent] = await auditKafka.admin.fetchTopicOffsets(topic);
      expect(BigInt(sent.high)).toBeGreaterThan(BigInt(sent.low));
      await source.worker.onModuleDestroy();
      await auditKafka.closeApp(source.identity);

      await waitForKafka(async () => {
        const [offset] = await auditKafka.admin.fetchTopicOffsets(topic);

        return offset.low === sent.high;
      }, 330_000);
      expect(await pending.findOne({ _id: row._id })).toMatchObject({
        event: row.event,
        attempts: 1,
      });

      await startAudit();
      const restarted = await startSource();
      expect(await historyFor(id)).toEqual([]);
      await restarted.worker.runDue();
      await waitForKafka(
        async () => !(await pending.findOne({ _id: row._id })),
      );
      await expectOriginal(id, row.event);
      await auditKafka.closeApp(restarted.identity);
    },
    390_000,
  );

  it('backs off after missing receipts, warns when the tenth expires and still delivers', async () => {
    const id = '000000000000000000000007';
    const row = await enqueue(id);
    const pending = connection.collection('audit_outbox');

    const { worker, identity } = await startSource();
    const [before] = await auditKafka.admin.fetchTopicOffsets(
      topics.auditSubmitted,
    );
    const warnings = jest.spyOn(Logger.prototype, 'warn');
    const receipts = jest
      .spyOn(audit.get(KafkaService), 'publish')
      .mockResolvedValue(undefined);

    for (const [index, ceiling] of [
      1000, 2000, 4000, 8000, 16000, 32000, 60000, 60000, 60000, 60000,
    ].entries()) {
      const start = Date.now();
      await worker.runDue();
      const finish = Date.now();
      await waitForCommit('audit', topics.auditSubmitted);
      const retry = await pending.findOne({ _id: row._id });
      assert(retry);
      expect(retry.attempts).toBe(index + 1);
      expect(retry.nextAttemptAt.getTime()).toBeGreaterThanOrEqual(
        start + ceiling / 2,
      );
      expect(retry.nextAttemptAt.getTime()).toBeLessThan(finish + ceiling);
      await pending.updateOne(
        { _id: row._id },
        { $set: { nextAttemptAt: new Date() } },
      );
    }

    expect(await historyFor(id)).toMatchObject([{ eventId: row.eventId }]);
    expect(warnings).not.toHaveBeenCalledWith(
      expect.objectContaining({ entryId: row.eventId }),
    );

    receipts.mockRestore();
    await worker.runDue();
    await waitForKafka(async () => !(await pending.findOne({ _id: row._id })));
    const [after] = await auditKafka.admin.fetchTopicOffsets(
      topics.auditSubmitted,
    );

    expect(BigInt(after.high) - BigInt(before.high)).toBe(11n);
    expect(warnings).toHaveBeenCalledWith({
      outbox: 'audit',
      entryId: row.eventId,
      attempt: 10,
      message: 'Audit acknowledgement overdue',
    });
    await expectOriginal(id, row.event);
    await auditKafka.closeApp(identity);
  }, 45_000);

  it('keeps pending writes when Kafka is disabled and never uses the read channel', async () => {
    const id = '000000000000000000000001';
    await enqueue(id);

    const offline = await auditKafka.startApp([], { enabled: false });
    const worker = new AuditOutboxPublisher(
      offline.get(KafkaService),
      firstRepository,
    );
    await worker.onModuleInit();
    await worker.runDue();

    expect(await historyFor(id)).toEqual([]);
    expect(
      await connection
        .collection('audit_outbox')
        .countDocuments({ 'event.target.id': id }),
    ).toBe(1);
  });

  it('resumes after restart and forwards the original pending event through Kafka exactly once', async () => {
    const id = '000000000000000000000002';
    const row = await enqueue(id);
    const pending = connection.collection('audit_outbox');

    const warnings = jest.spyOn(Logger.prototype, 'warn');
    const invalid = {
      ...row.event,
      eventId: randomUUID(),
      actor: { type: 'unknown', userId: 'admin-1' },
    };
    await pending.insertOne({
      eventId: invalid.eventId,
      event: invalid,
      nextAttemptAt: new Date(),
    });

    const { identity, worker } = await startSource();
    const receipt = {
      source: 'identity',
      eventId: row.eventId,
      digest: auditDigest(row.event),
      result: 'stored' as const,
    };
    const metadata = {
      key: id,
      processId: row.event.processId,
      causationId: row.eventId,
    };
    const topic = topics.auditReceipt;

    const auditKafkaService = audit.get(KafkaService);

    await identity.get(KafkaService).publish(topic, receipt, metadata);

    for (const mismatch of [
      { source: 'media' },
      { eventId: randomUUID() },
      { digest: 'a'.repeat(64) },
    ]) {
      await auditKafkaService.publish(
        topic,
        { ...receipt, ...mismatch },
        metadata,
      );
    }

    for (const mismatch of [
      { key: randomUUID() },
      { processId: randomUUID() },
      { causationId: randomUUID() },
    ]) {
      await auditKafkaService.publish(topic, receipt, {
        ...metadata,
        ...mismatch,
      });
    }

    await waitForCommit('identity', topic);

    expect(await pending.findOne({ _id: row._id })).toEqual(row);

    await worker.runDue();
    await waitForKafka(async () => !(await pending.findOne({ _id: row._id })));

    await waitForKafka(
      async () =>
        !!(await pending.findOne({
          eventId: invalid.eventId,
          failedAt: { $ne: null },
        })),
    );
    expect(await pending.findOne({ eventId: invalid.eventId })).toMatchObject({
      failureCode: 'invalid',
    });

    await auditKafkaService.publish(topic, receipt, metadata);
    await waitForCommit('identity', topic);

    expect(await pending.findOne({ _id: row._id })).toBeNull();
    expect(await pending.findOne({ eventId: invalid.eventId })).toMatchObject({
      failureCode: 'invalid',
    });

    await pending.insertOne({ ...row, nextAttemptAt: new Date() });
    await worker.runDue();
    await waitForKafka(async () => !(await pending.findOne({ _id: row._id })));

    await pending.insertOne({
      ...row,
      event: { ...row.event, actor: { userId: 'another-admin' } },
      nextAttemptAt: new Date(),
    });
    await worker.runDue();
    await waitForKafka(
      async () =>
        !!(await pending.findOne({ _id: row._id, failureCode: 'conflict' })),
    );

    const [before] = await auditKafka.admin.fetchTopicOffsets(
      topics.auditSubmitted,
    );
    await pending.updateMany(
      { failedAt: { $ne: null } },
      { $set: { nextAttemptAt: new Date() } },
    );

    const nextId = '000000000000000000000008';
    await enqueue(nextId);
    await worker.runDue();
    await waitForKafka(
      async () => !(await pending.findOne({ 'event.target.id': nextId })),
    );
    const [after] = await auditKafka.admin.fetchTopicOffsets(
      topics.auditSubmitted,
    );
    expect(BigInt(after.high) - BigInt(before.high)).toBe(1n);
    expect(await historyFor(nextId)).toHaveLength(1);

    for (const [entryId, code] of [
      [invalid.eventId, 'invalid'],
      [row.eventId, 'conflict'],
    ]) {
      expect(warnings).toHaveBeenCalledWith({
        outbox: 'audit',
        entryId,
        code,
        message: 'Audit rejected event',
      });
      expect(await pending.findOne({ eventId: entryId })).toMatchObject({
        failureCode: code,
        failedAt: expect.any(Date),
      });
    }

    await expectOriginal(id, row.event);
    await auditKafka.closeApp(identity);
  }, 30_000);

  it('rolls back the business write when MongoDB rejects the outbox write', async () => {
    const roleId = '000000000000000000000004';
    const roles = connection.model(
      RoleDestination.name,
      RoleDestination.schema,
    );
    const database = connection.getClient().db(connection.name);
    await roles.init();
    await database.command({
      collMod: 'audit_outbox',
      validator: { 'event.target.id': { $ne: roleId } },
    });

    try {
      await expect(
        writes.transact({ actorUserId: 'admin-1' }, async (session) => {
          const [role] = await roles.create([{ name: 'cancelled-role' }], {
            session,
          });

          return { value: role, event: roleChanged(roleId) };
        }),
      ).rejects.toThrow('Document failed validation');
      expect(await roles.exists({ name: 'cancelled-role' })).toBeNull();

      expect(await historyFor(roleId)).toEqual([]);
    } finally {
      await database.command({ collMod: 'audit_outbox', validator: {} });
    }
  });
});

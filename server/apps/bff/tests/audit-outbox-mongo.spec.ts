import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer, type AddressInfo } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';

import {
  type INestApplication,
  type INestMicroservice,
  Logger,
  ServiceUnavailableException,
  ValidationPipe,
} from '@nestjs/common';
import { ClientGrpcProxy, type ClientGrpc } from '@nestjs/microservices';
import { MongooseModule } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { createConnection, type Connection } from 'mongoose';
import { mergeMap, of, Subject, throwError } from 'rxjs';

import { AuditModule } from '@audit/audit.module';
import { AuditController } from '@bff/audit/controllers/audit.controller';
import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import { GrpcLoggingInterceptor } from '@common/interceptors/grpc-logging.interceptor';
import { HttpResponseInterceptor } from '@common/interceptors/http-response.interceptor';
import type { ResponseDto } from '@common/interfaces/gateway/response.interface';
import {
  AUDIT_SERVICE_NAME,
  type AppendAuditEventResponse,
  type AuditServiceClient,
  type ListAuditEventsResponse,
} from '@common/interfaces/grpc/audit/v1/audit';
import { AuditOutboxDestination } from '@common/schemas/audit-outbox.schema';
import { RoleDestination } from '@common/schemas/role.schema';
import { UserDestination } from '@common/schemas/user.schema';
import { requestGrpcData } from '@common/utils/rpc.util';
import { AuditOutboxRepository } from '@identity/audit-outbox/repositories/audit-outbox.repository';
import { AuditOutboxPublisher } from '@identity/audit-outbox/services/audit-outbox.publisher';
import {
  type AuditMutation,
  AuditOutboxService,
} from '@identity/audit-outbox/services/audit-outbox.service';

import { dropOutboxTestDatabases } from '@bff/test/outbox-mongo-fixture';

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

async function waitFor(expectation: () => void) {
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      expectation();

      return;
    } catch {
      await delay(100);
    }
  }

  expectation();
}

describeWithMongo('Audit delivery through the Identity outbox', () => {
  let connection: Connection;
  let secondConnection: Connection;
  let audit: INestMicroservice;
  let auditClient: ClientGrpcProxy;
  let bff: INestApplication;
  let writes: AuditOutboxService;
  let firstRepository: AuditOutboxRepository;
  let secondRepository: AuditOutboxRepository;
  let receiver: AuditServiceClient;
  const dbName = `audit_outbox_test_${randomUUID()}`;
  const auditDbName = `${dbName}_history`;
  const publishers: AuditOutboxPublisher[] = [];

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

    const endpoint = { host: '127.0.0.1', port: await freePort() };
    const auditOptions = grpcOptions(GRPC_SERVICES.AUDIT_SERVICE, endpoint);
    const auditModule = await Test.createTestingModule({
      imports: [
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
    receiver = auditClient.getService<AuditServiceClient>(AUDIT_SERVICE_NAME);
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
  });

  afterAll(async () => {
    await bff?.close();
    auditClient?.close();
    await audit?.close();
    await secondConnection?.close();

    await connection?.close();
    await dropOutboxTestDatabases(mongoUri, [dbName, auditDbName]);
  });

  async function publisher(
    repository: AuditOutboxRepository,
    appendAuditEvent: AuditServiceClient['appendAuditEvent'],
  ) {
    const client: ClientGrpc = {
      getService: <T>() => ({ ...receiver, appendAuditEvent }) as T,
      getClientByServiceName:
        auditClient.getClientByServiceName.bind(auditClient),
    };
    const worker = new AuditOutboxPublisher(client, repository);
    publishers.push(worker);
    await worker.onModuleInit();

    return worker;
  }

  function roleChanged(id: string): AuditMutation {
    return {
      action: 'role.update',
      target: { type: 'role', id },
      changes: { roleUpdated: { displayNameVi: { after: 'Điều hành' } } },
    };
  }

  function enqueue(roleId: string) {
    return writes.transact({ actorUserId: 'admin-1' }, async () => ({
      value: roleId,
      event: roleChanged(roleId),
    }));
  }

  async function historyFor(id: string) {
    const response = await fetch(`${await bff.getUrl()}/api/audit/events`);
    expect(response.status).toBe(200);
    const history =
      (await response.json()) as ResponseDto<ListAuditEventsResponse>;

    return history.data?.events.filter((event) => event.target?.id === id);
  }

  it('lets a new Identity worker recover after the first lease expires and ignores the old acknowledgement', async () => {
    const firstReply = new Subject<AppendAuditEventResponse>();
    const firstCall = jest.fn<
      ReturnType<AuditServiceClient['appendAuditEvent']>,
      Parameters<AuditServiceClient['appendAuditEvent']>
    >(() => firstReply);
    const secondCall = jest
      .fn(receiver.appendAuditEvent)
      .mockReturnValueOnce(throwError(() => new ServiceUnavailableException()));
    const first = await publisher(firstRepository, firstCall);
    const second = await publisher(secondRepository, secondCall);
    const roleId = '000000000000000000000001';
    await enqueue(roleId);
    const now = jest.spyOn(Date, 'now');

    try {
      first.onApplicationBootstrap();
      await waitFor(() => expect(firstCall).toHaveBeenCalledTimes(1));
      await second.runDue();
      expect(secondCall).not.toHaveBeenCalled();

      now.mockReturnValue(Date.now() + 31_000);
      await second.runDue();
      expect(secondCall).toHaveBeenCalledTimes(1);
      const { event } = firstCall.mock.calls[0][0];
      assert(event);
      const { eventId } = event;
      firstReply.next({ eventId, duplicate: false });
      await first.onModuleDestroy();

      now.mockReturnValue(Date.now() + 60_000);
      await second.runDue();
      expect(secondCall).toHaveBeenCalledTimes(2);
      expect(await historyFor(roleId)).toEqual([
        expect.objectContaining({ eventId }),
      ]);
    } finally {
      firstReply.complete();
    }
  }, 10000);

  it('keeps retrying after the tenth failure and deduplicates a lost acknowledgement', async () => {
    const logger = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const warning = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const send = jest.fn(receiver.appendAuditEvent);

    for (let attempt = 0; attempt < 10; attempt++) {
      send.mockReturnValueOnce(
        throwError(() => new ServiceUnavailableException()),
      );
    }

    send.mockImplementationOnce((...args) =>
      receiver
        .appendAuditEvent(...args)
        .pipe(
          mergeMap(() => throwError(() => new ServiceUnavailableException())),
        ),
    );
    const worker = await publisher(firstRepository, send);
    const roleId = '000000000000000000000002';
    await enqueue(roleId);
    const now = jest.spyOn(Date, 'now');

    for (let attempt = 1; attempt <= 11; attempt++) {
      await worker.runDue();
      expect(send).toHaveBeenCalledTimes(attempt);
      now.mockReturnValue(Date.now() + 60_000);
    }

    const saved = await historyFor(roleId);
    expect(saved).toHaveLength(1);
    await worker.runDue();
    expect(send).toHaveBeenCalledTimes(12);
    expect(send.mock.calls[11][0]).toEqual(send.mock.calls[0][0]);
    expect(await historyFor(roleId)).toEqual(saved);
    expect(
      logger.mock.calls.filter(([entry]) => entry.outbox === 'audit'),
    ).toHaveLength(11);
    expect(warning).toHaveBeenCalledTimes(1);
    expect(warning).toHaveBeenCalledWith(
      expect.objectContaining({ outbox: 'audit', attempt: 10 }),
    );
  });

  it('keeps a permanently rejected event for investigation and retries a wrong acknowledgement', async () => {
    const roleId = '000000000000000000000003';
    const send = jest.fn(receiver.appendAuditEvent);
    send.mockReturnValueOnce(of({ eventId: randomUUID(), duplicate: false }));
    send.mockImplementationOnce(({ event }, ...args) => {
      assert(event);

      return receiver.appendAuditEvent(
        { event: { ...event, processId: 'different' } },
        ...args,
      );
    });
    const worker = await publisher(firstRepository, send);
    await enqueue(roleId);
    await worker.runDue();
    const enqueued = send.mock.calls[0][0];
    await requestGrpcData(receiver.appendAuditEvent, enqueued);
    const now = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 60_000);
    await worker.runDue();

    now.mockReturnValue(Date.now() + 60_000);
    await worker.runDue();
    expect(send).toHaveBeenCalledTimes(2);
    expect(await historyFor(roleId)).toEqual([
      expect.objectContaining({ eventId: enqueued.event?.eventId }),
    ]);
    const outbox = connection.model(AuditOutboxDestination.name);
    expect(
      await outbox.findOne({ eventId: enqueued.event?.eventId }).lean(),
    ).toMatchObject({
      failedAt: expect.any(Date),
    });
  });

  it('rolls back the business write when MongoDB rejects the outbox write', async () => {
    const send = jest.fn(receiver.appendAuditEvent);
    const worker = await publisher(firstRepository, send);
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
      await worker.runDue();
      expect(send).not.toHaveBeenCalled();
      expect(await historyFor(roleId)).toEqual([]);
    } finally {
      await database.command({ collMod: 'audit_outbox', validator: {} });
    }
  });
});

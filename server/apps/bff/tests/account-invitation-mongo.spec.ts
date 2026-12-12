import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer, type AddressInfo } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';

import {
  type INestApplication,
  type INestMicroservice,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ClientGrpcProxy, type GrpcOptions } from '@nestjs/microservices';
import { MongooseModule } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { createConnection, type Connection } from 'mongoose';

import { AuditModule } from '@audit/audit.module';
import { AuditController } from '@bff/audit/controllers/audit.controller';
import { AuthController } from '@bff/auth/controllers/auth.controller';
import { InternalUserController } from '@bff/user/controllers/internal-user.controller';
import { UserController } from '@bff/user/controllers/user.controller';
import { AccessTokenModule } from '@common/configuration/access-token.config';
import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import {
  ACCESS_TOKEN_MAX_AGE_SECONDS,
  ACCESS_TOKEN_USE,
} from '@common/constants/access-token.constants';
import { PERMISSION, ROLE } from '@common/constants/enum/role.enum';
import { PermissionGuard } from '@common/guards/permissions.guard';
import { UserGuard } from '@common/guards/user.guard';
import { ExceptionInterceptor } from '@common/interceptors/exception.interceptor';
import { GrpcLoggingInterceptor } from '@common/interceptors/grpc-logging.interceptor';
import { HttpResponseInterceptor } from '@common/interceptors/http-response.interceptor';
import type { ResponseDto } from '@common/interfaces/gateway/response.interface';
import type { ListAuditEventsResponse } from '@common/interfaces/grpc/audit/v1/audit';
import type {
  CustomerAccount,
  InternalUser,
  InternalUserInvitationResponse,
  ListCustomersResponse,
} from '@common/interfaces/grpc/identity/v1/identity';
import { LoggerMiddleware } from '@common/middlewares/logger.middleware';
import type { EmailOutbox } from '@common/schemas/email-outbox.schema';
import { RoleDestination } from '@common/schemas/role.schema';
import { UserDestination } from '@common/schemas/user.schema';
import { AuthModule } from '@identity/auth/auth.module';
import { AuditOutboxPublisher } from '@identity/audit-outbox/services/audit-outbox.publisher';
import { EmailOutboxPublisher } from '@identity/email-outbox/services/email-outbox.publisher';
import { NotificationModule } from '@notification/notification.module';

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

async function responseData<T>(response: Response) {
  const { data } = (await response.json()) as ResponseDto<T>;
  assert(data !== undefined);

  return data;
}

describeWithMongo('Account invitations through BFF and Identity', () => {
  let connection: Connection;
  let identity: INestMicroservice;
  let identityOptions: GrpcOptions;
  let notification: INestMicroservice;
  let notificationOptions: GrpcOptions;
  let audit: INestMicroservice;
  let auditOptions: GrpcOptions;
  let auditClient: ClientGrpcProxy;
  let identityClient: ClientGrpcProxy;
  let bff: INestApplication;
  const dbName = `invitation_outbox_${randomUUID()}`;
  const auditDbName = `${dbName}_audit`;
  let actor: { userId: string; profileId: string; roleId: string };
  let staffRoleId: string;
  const provider = jest.fn<Promise<Response>, [RequestInit]>();
  const originalFetch = global.fetch;
  const originalAccessKey = process.env['AC_TOKEN_KEY'];
  const keys = {
    RF_TOKEN_KEY: 'refresh-token-secret-for-invitation-test',
    PUBLIC_ORIGIN: 'https://accounts.example.test',
  };

  beforeAll(async () => {
    process.env['AC_TOKEN_KEY'] = 'access-token-secret-for-invitation-test';
    connection = await createConnection(mongoUri, { dbName }).asPromise();
    const roleModel = connection.model(
      RoleDestination.name,
      RoleDestination.schema,
    );
    const [administrator, staff] = await roleModel.create([
      { name: ROLE.ADMINISTRATOR, permissions: Object.values(PERMISSION) },
      { name: 'staff', permissions: [PERMISSION.UI_DASHBOARD] },
      { name: ROLE.CLIENT },
    ]);
    const admin = await connection
      .model(UserDestination.name, UserDestination.schema)
      .create({
        email: 'admin@example.test',
        fullName: 'Invitation Admin',
        userId: randomUUID(),
        roles: [administrator._id],
      });
    actor = {
      userId: admin.userId,
      profileId: admin.id,
      roleId: administrator.id,
    };
    staffRoleId = staff.id;

    const endpoint = { host: '127.0.0.1', port: await freePort() };
    notificationOptions = grpcOptions(
      GRPC_SERVICES.NOTIFICATION_SERVICE,
      endpoint,
    );
    const notificationModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              EMAIL_CONFIG: { API_KEY: 'test', FROM: 'test@example.test' },
            }),
          ],
        }),
        NotificationModule,
      ],
    }).compile();
    notification = notificationModule.createNestMicroservice({
      ...notificationOptions,
      logger: false,
    });
    notification.useGlobalInterceptors(new GrpcLoggingInterceptor());
    await notification.listen();

    auditOptions = grpcOptions(GRPC_SERVICES.AUDIT_SERVICE, {
      host: '127.0.0.1',
      port: await freePort(),
    });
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

    identityOptions = grpcOptions(GRPC_SERVICES.IDENTITY_SERVICE, {
      host: '127.0.0.1',
      port: await freePort(),
    });
    identity = await startIdentity();
    identityClient = new ClientGrpcProxy(identityOptions.options);
    auditClient = new ClientGrpcProxy(auditOptions.options);
    const bffModule = await Test.createTestingModule({
      imports: [AccessTokenModule],
      controllers: [
        AuditController,
        AuthController,
        InternalUserController,
        UserController,
      ],
      providers: [
        { provide: GRPC_SERVICES.IDENTITY_SERVICE, useValue: identityClient },
        { provide: GRPC_SERVICES.AUDIT_SERVICE, useValue: auditClient },
        { provide: APP_GUARD, useClass: UserGuard },
        { provide: APP_GUARD, useClass: PermissionGuard },
      ],
    }).compile();
    bff = bffModule.createNestApplication({ logger: false });
    bff.setGlobalPrefix('api');
    bff.useGlobalPipes(new ValidationPipe({ transform: true }));
    const middleware = new LoggerMiddleware();
    bff.use(middleware.use.bind(middleware));
    bff.useGlobalInterceptors(
      new ExceptionInterceptor(),
      new HttpResponseInterceptor(),
    );
    await bff.listen(0, '127.0.0.1');
  }, 30_000);

  async function startIdentity(options = identityOptions) {
    const identityModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              AUTH_CONFIG: keys,
              GRPC_SERV: {
                [GRPC_SERVICES.NOTIFICATION_SERVICE]: notificationOptions,
                [GRPC_SERVICES.MEDIA_SERVICE]: grpcOptions(
                  GRPC_SERVICES.MEDIA_SERVICE,
                ),
                [GRPC_SERVICES.AUDIT_SERVICE]: auditOptions,
              },
            }),
          ],
        }),
        MongooseModule.forRoot(mongoUri, { dbName }),
        AuthModule,
      ],
    }).compile();
    const service = identityModule.createNestMicroservice({
      ...options,
      logger: false,
    });
    service.useGlobalInterceptors(new GrpcLoggingInterceptor());
    const scheduler = jest
      .spyOn(service.get(EmailOutboxPublisher), 'onApplicationBootstrap')
      .mockImplementation(() => undefined);
    const auditScheduler = jest
      .spyOn(service.get(AuditOutboxPublisher), 'onApplicationBootstrap')
      .mockImplementation(() => undefined);

    try {
      await service.listen();
    } finally {
      scheduler.mockRestore();
      auditScheduler.mockRestore();
    }

    return service;
  }

  beforeEach(async () => {
    await identity.get(AuditOutboxPublisher).runDue();
    provider
      .mockReset()
      .mockImplementation(async () => Response.json({ id: 'accepted' }));
    jest.spyOn(global, 'fetch').mockImplementation((input, options) => {
      if (input === 'https://api.resend.com/emails' && options) {
        return provider(options);
      }

      return originalFetch(input, options);
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await bff?.close();
    identityClient?.close();
    auditClient?.close();
    await identity?.close();
    await notification?.close();
    await audit?.close();

    await connection?.close();
    await dropOutboxTestDatabases(mongoUri, [dbName, auditDbName]);

    if (originalAccessKey === undefined) {
      delete process.env['AC_TOKEN_KEY'];
    } else {
      process.env['AC_TOKEN_KEY'] = originalAccessKey;
    }
  });

  async function call(
    path: string,
    method = 'GET',
    body?: object,
    permissions = Object.values(PERMISSION),
  ) {
    const token = await bff.get(JwtService).signAsync(
      {
        sub: actor.userId,
        profileId: actor.profileId,
        roleId: actor.roleId,
        roleName: ROLE.ADMINISTRATOR,
        permissions,
        tokenUse: ACCESS_TOKEN_USE,
      },
      { expiresIn: ACCESS_TOKEN_MAX_AGE_SECONDS },
    );

    return fetch(`${await bff.getUrl()}/api/${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Connection: 'close',
      },
      body: body && JSON.stringify(body),
    });
  }

  function createAccount(audience: 'internal' | 'customers', email: string) {
    return call(`user/${audience}`, 'POST', {
      email,
      fullName: 'Invitation Fixture',
      locale: 'en',
      ...(audience === 'internal' && { roles: [staffRoleId] }),
    });
  }

  function resend(path: string, permissions?: PERMISSION[]) {
    return call(`${path}/invitation`, 'POST', { locale: 'en' }, permissions);
  }

  function deliverDue() {
    return identity.get(EmailOutboxPublisher).runDue();
  }

  async function auditEvents() {
    const { events } = await responseData<ListAuditEventsResponse>(
      await call('audit/events?limit=100'),
    );

    return events;
  }

  function activate(request: RequestInit, endpoint = 'accept-invitation') {
    const link = new URL(
      JSON.parse(String(request.body)).text.split('\n\n')[1],
    );

    return call(`auth/${endpoint}`, 'POST', {
      token: link.hash.slice(1),
      password: 'invitation password fixture',
    });
  }

  function deliveryTo(email: string) {
    return provider.mock.calls
      .map(([request]) => request)
      .filter((request) => String(request.body).includes(email));
  }

  it('reads only requested internal accounts in a list request with the existing permission', async () => {
    const { user } = await responseData<InternalUserInvitationResponse>(
      await createAccount('internal', 'page-batch@example.test'),
    );
    assert(user);
    const ids = new URLSearchParams([
      ['userIds', user.userId],
      ['userIds', 'missing-user'],
    ]);
    const fullList = await responseData<InternalUser[]>(
      await call('user/internal'),
    );
    expect(fullList.some(({ userId }) => userId !== user.userId)).toBe(true);
    const path = 'user/internal?' + ids.toString();

    const listed = await responseData<InternalUser[]>(await call(path));
    expect(listed).toEqual([expect.objectContaining({ userId: user.userId })]);
    expect((await call(path, 'GET', undefined, [])).status).toBe(403);

    await deliverDue();
  });

  it.each(['internal', 'customers'] as const)(
    'queues a new %s account invitation and activates it using the delivered link',
    async (audience) => {
      const email = `${audience}@example.test`;
      const clock = Date.now();
      const now = jest.spyOn(Date, 'now').mockReturnValue(clock);
      const result = await createAccount(audience, email);
      expect(result.status).toBe(201);
      const data = await responseData<InternalUserInvitationResponse>(result);
      expect(data).toMatchObject({
        invitationDelivery: 'pending',
        user: {
          email,
          status: 'pending',
          invitationDelivery: 'pending',
          invitationResendAt: new Date(clock + 60_000).toISOString(),
        },
      });

      now.mockRestore();
      await deliverDue();
      await identity.get(AuditOutboxPublisher).runDue();
      const [request] = deliveryTo(email);
      assert(request);
      const { user } = data;
      assert(user);
      expect(
        (await auditEvents()).some(({ target }) => target?.id === user.userId),
      ).toBe(true);

      const listPath = `user/${audience}${audience === 'customers' ? `?search=${email}` : ''}`;
      const listing = await call(listPath);
      const rows =
        audience === 'customers'
          ? (await responseData<ListCustomersResponse>(listing)).customers
          : await responseData<InternalUser[]>(listing);
      expect(rows).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ email, invitationDelivery: 'sent' }),
        ]),
      );
      expect((await activate(request, 'reset-password')).status).toBe(400);
      expect((await activate(request)).status).toBe(200);
      expect((await activate(request)).status).toBe(400);

      const active = await responseData<CustomerAccount | InternalUser>(
        await call(`user/${audience}/${user.userId}`),
      );
      expect(active.status).toBe('active');
      expect(active).not.toHaveProperty('invitationDelivery');
    },
    15_000,
  );

  it.each(['internal', 'customers'] as const)(
    'resends the %s invitation only after completion and cooldown and rejects the old link',
    async (audience) => {
      const email = `resend-${audience}@example.test`;
      let clock = Date.now();
      jest.spyOn(Date, 'now').mockImplementation(() => clock);
      provider.mockResolvedValueOnce(new Response(null, { status: 503 }));
      const { user } = await responseData<InternalUserInvitationResponse>(
        await createAccount(audience, email),
      );
      assert(user);
      const path = `user/${audience}/${user.userId}`;
      const wrongPath = `user/${audience === 'internal' ? 'customers' : 'internal'}/${user.userId}`;

      expect((await resend(wrongPath)).status).toBe(404);
      expect(
        (
          await resend(path, [
            PERMISSION.USER_GET_ALL,
            PERMISSION.CUSTOMER_GET_ALL,
          ])
        ).status,
      ).toBe(403);
      await deliverDue();
      clock += 59_999;
      expect((await resend(path)).status).toBe(409);

      clock += 1;
      expect((await resend(path)).status).toBe(409);
      await deliverDue();
      const [original, retry] = deliveryTo(email);
      expect(retry.body).toBe(original.body);
      expect(new Headers(retry.headers).get('idempotency-key')).toBe(
        new Headers(original.headers).get('idempotency-key'),
      );

      const results = await Promise.all([resend(path), resend(path)]);
      expect(results.map((response) => response.status).sort()).toEqual([
        200, 409,
      ]);
      const accepted = results.find((response) => response.ok);
      assert(accepted);

      expect(
        await responseData<InternalUserInvitationResponse>(accepted),
      ).toMatchObject({
        user: { userId: user.userId },
        invitationDelivery: 'pending',
      });
      expect((await activate(original)).status).toBe(400);
      await deliverDue();
      const attempts = deliveryTo(email);
      expect(attempts).toHaveLength(3);
      expect((await activate(attempts[2])).status).toBe(200);
    },
    15_000,
  );

  it('rolls back the account and invitation when its audit entry cannot be saved', async () => {
    const email = 'transaction-abort@example.test';
    const history = await auditEvents();
    const database = connection.db;
    assert(database);

    await database.command({
      collMod: 'audit_outbox',
      validator: { eventId: { $eq: 'blocked-for-test' } },
    });

    try {
      const response = await createAccount('customers', email);
      expect(response.ok).toBe(false);
    } finally {
      await database.command({ collMod: 'audit_outbox', validator: {} });
    }

    await deliverDue();
    await identity.get(AuditOutboxPublisher).runDue();
    const data = await responseData<ListCustomersResponse>(
      await call(`user/customers?search=${email}`),
    );
    expect(data.total).toBe(0);
    expect(deliveryTo(email)).toHaveLength(0);
    expect(await auditEvents()).toEqual(history);
    expect((await createAccount('customers', email)).status).toBe(201);
    await deliverDue();
    await identity.get(AuditOutboxPublisher).runDue();
  }, 15_000);

  it('delivers both records after restarting Identity when the create response is lost', async () => {
    const email = 'restart-invitation@example.test';
    const history = await auditEvents();
    const now = jest.spyOn(Date, 'now').mockReturnValue(Date.now() - 60_000);
    provider.mockRejectedValueOnce(new Error('Provider acknowledgement lost'));
    const response = await createAccount('customers', email);
    expect(response.status).toBe(201);
    await response.body?.cancel();
    await deliverDue();
    const [original] = deliveryTo(email);
    expect(original).toBeDefined();
    expect(await auditEvents()).toEqual(history);

    await identity.close();
    now.mockRestore();
    identity = await startIdentity();
    await deliverDue();
    await identity.get(AuditOutboxPublisher).runDue();

    const data = await responseData<ListCustomersResponse>(
      await call(`user/customers?search=${email}`),
    );
    expect(data.total).toBe(1);
    expect(
      (await auditEvents()).filter(
        ({ target }) => target?.id === data.customers[0].userId,
      ),
    ).toEqual([
      expect.objectContaining({
        target: expect.objectContaining({ id: data.customers[0].userId }),
      }),
    ]);
    const [, retry] = deliveryTo(email);
    expect(retry.body).toBe(original.body);
    expect(new Headers(retry.headers).get('idempotency-key')).toBe(
      new Headers(original.headers).get('idempotency-key'),
    );
    expect((await createAccount('customers', email)).status).toBe(409);
    expect((await activate(retry)).status).toBe(200);
  }, 15_000);

  it.each(['unlock', 'delete'] as const)(
    'cancels a pending retry after an account is locked and then subject to %s',
    async (action) => {
      const email = `cancel-invitation-${action}@example.test`;
      let clock = Date.now();
      jest.spyOn(Date, 'now').mockImplementation(() => clock);
      provider.mockResolvedValueOnce(new Response(null, { status: 503 }));
      const { user } = await responseData<InternalUserInvitationResponse>(
        await createAccount('internal', email),
      );
      assert(user);
      const { userId } = user;
      const path = `user/internal/${userId}`;
      await deliverDue();
      const [original] = deliveryTo(email);
      expect(
        (await call(`${path}/status`, 'PATCH', { locked: true })).status,
      ).toBe(200);
      expect((await activate(original)).status).toBe(400);

      if (action === 'delete') {
        expect(
          (
            await call('user/internal/bulk-delete', 'POST', {
              userIds: [userId],
            })
          ).status,
        ).toBe(200);
      } else {
        expect(
          (await call(`${path}/status`, 'PATCH', { locked: false })).status,
        ).toBe(200);
      }

      clock += 60_000;
      await deliverDue();
      expect(deliveryTo(email)).toHaveLength(1);
      expect((await activate(original)).status).toBe(400);

      if (action === 'delete') {
        expect((await call(path)).status).toBe(404);
      } else {
        const data = await responseData<InternalUser>(await call(path));
        expect(data.invitationDelivery).toBe('failed');
        expect((await resend(path)).status).toBe(200);
        await deliverDue();
      }

      await identity.get(AuditOutboxPublisher).runDue();
    },
    15_000,
  );

  it('ignores an old provider acknowledgement after a replacement invitation is queued', async () => {
    const email = 'acknowledgement@example.test';
    let clock = Date.now();
    jest.spyOn(Date, 'now').mockImplementation(() => clock);
    let markAttemptStarted!: () => void;
    const attemptStarted = new Promise<void>((resolve) => {
      markAttemptStarted = resolve;
    });
    let acknowledgeOld!: (value: Response) => void;
    const oldResponse = new Promise<Response>((resolve) => {
      acknowledgeOld = resolve;
    });
    let acknowledgeNew!: (value: Response) => void;
    const newResponse = new Promise<Response>((resolve) => {
      acknowledgeNew = resolve;
    });
    provider
      .mockImplementationOnce(() => {
        markAttemptStarted();

        return oldResponse;
      })
      .mockResolvedValueOnce(new Response(null, { status: 400 }))
      .mockReturnValue(newResponse);

    const { user } = await responseData<InternalUserInvitationResponse>(
      await createAccount('customers', email),
    );
    assert(user);
    const path = `user/customers/${user.userId}`;
    const first = deliverDue();
    let second: INestMicroservice | undefined;

    try {
      await attemptStarted;
      second = await startIdentity(
        grpcOptions(GRPC_SERVICES.IDENTITY_SERVICE, {
          host: '127.0.0.1',
          port: await freePort(),
        }),
      );
      clock += 31_000;
      await second.get(EmailOutboxPublisher).runDue();
      const failed = await responseData<CustomerAccount>(await call(path));
      expect(failed.invitationDelivery).toBe('failed');
      expect((await resend(path)).status).toBe(409);

      clock += 29_000;
      expect((await resend(path)).status).toBe(200);
      expect((await activate(deliveryTo(email)[0])).status).toBe(400);

      clock -= 1;
      acknowledgeOld(Response.json({ id: 'late' }));
      await first;

      const pending = await responseData<CustomerAccount>(await call(path));
      expect(pending.invitationDelivery).toBe('pending');
      clock += 1;
      acknowledgeNew(Response.json({ id: 'current' }));
      await second.get(EmailOutboxPublisher).runDue();
      await deliverDue();
      const sent = await responseData<CustomerAccount>(await call(path));
      expect(sent.invitationDelivery).toBe('sent');
    } finally {
      acknowledgeOld(Response.json({ id: 'cleanup-old' }));
      acknowledgeNew(Response.json({ id: 'cleanup-new' }));
      await first;
      await second?.close();
    }
  }, 20_000);

  it('purges completed email requests on schedule while preserving invitation status and Audit history', async () => {
    const database = connection.db;
    assert(database);
    const requests = database.collection<EmailOutbox>('email_outbox');
    const realNow = Date.now.bind(Date);
    const wallTime = realNow();
    let clock = wallTime;
    jest.spyOn(Date, 'now').mockImplementation(() => clock);
    const retained: string[] = [];
    const dueForPurge: string[] = [];
    const accounts: { userId: string; email: string }[] = [];
    const outcomes = [
      { name: 'sent', status: 'sent', days: 7, elapsed: 0 },
      { name: 'cancelled', status: 'cancelled', days: 7, elapsed: 6000 },
      { name: 'expired', status: 'expired', days: 7, elapsed: 1_800_000 },
      { name: 'failed', status: 'failed', days: 30, elapsed: 0 },
      { name: 'unstarted', status: 'failed', days: 30, elapsed: 900_001 },
    ];

    for (const { name, status, days, elapsed } of outcomes) {
      for (const pastDeadline of [false, true]) {
        const email = `retention-${name}-${pastDeadline ? 'past' : 'before'}@example.test`;
        const audience = name === 'unstarted' ? 'internal' : 'customers';
        const purgeTime = wallTime + (pastDeadline ? -3_600_000 : 3_600_000);
        const finishedAt = purgeTime - days * 86_400_000;
        clock = finishedAt - elapsed;
        const { user } = await responseData<InternalUserInvitationResponse>(
          await createAccount(audience, email),
        );
        assert(user);
        accounts.push({ userId: user.userId, email });
        const pending = await requests.findOne({ email, current: true });
        assert(pending);
        const { requestId } = pending;
        expect(pending).not.toHaveProperty('purgeAt');
        (pastDeadline ? dueForPurge : retained).push(requestId);

        if (name === 'cancelled' || name === 'expired') {
          provider.mockResolvedValueOnce(new Response(null, { status: 503 }));
          await deliverDue();
          expect(await requests.findOne({ requestId })).toHaveProperty(
            'encryptedPayload',
            expect.any(String),
          );
        } else if (name === 'failed') {
          provider.mockResolvedValueOnce(new Response(null, { status: 400 }));
        }

        if (name === 'cancelled') {
          const locked = await call(
            `user/customers/${user.userId}/status`,
            'PATCH',
            {
              locked: true,
            },
          );
          expect(locked.status).toBe(200);
        }

        clock = finishedAt;
        await deliverDue();

        if (!pastDeadline) {
          const completed = await requests.findOne({ requestId });
          expect(completed).toMatchObject({
            status,
            purgeAt: new Date(purgeTime),
          });
          expect(completed).not.toHaveProperty('encryptedPayload');
        }
      }
    }

    const replacedEmail = 'retention-replaced@example.test';
    const replacedDeadline = realNow() + 15_000;
    clock = replacedDeadline - 604_800_000;
    const { user: replacement } =
      await responseData<InternalUserInvitationResponse>(
        await createAccount('customers', replacedEmail),
      );
    assert(replacement);
    accounts.push({ userId: replacement.userId, email: replacedEmail });
    await deliverDue();
    const original = await requests.findOne({
      email: replacedEmail,
      current: true,
    });
    assert(original);
    expect(original).toMatchObject({
      status: 'sent',
      purgeAt: new Date(replacedDeadline),
    });
    dueForPurge.push(original.requestId);
    clock += 60_000;
    expect((await resend(`user/customers/${replacement.userId}`)).status).toBe(
      200,
    );
    expect(
      await requests.findOne({ requestId: original.requestId }),
    ).toHaveProperty('current', false);

    clock = realNow();
    provider.mockResolvedValueOnce(new Response(null, { status: 400 }));
    await deliverDue();
    const activeEmail = 'retention-active@example.test';
    expect((await createAccount('customers', activeEmail)).status).toBe(201);
    await identity.get(AuditOutboxPublisher).runDue();
    const targetIds = new Set(accounts.map(({ userId }) => userId));
    const historyBefore = (await auditEvents()).filter(({ target }) =>
      target ? targetIds.has(target.id) : false,
    );
    expect(new Set(historyBefore.map(({ target }) => target?.id))).toEqual(
      targetIds,
    );

    const overdue = { requestId: { $in: dueForPurge } };
    const timeout = performance.now() + 105_000;

    while (
      (await requests.countDocuments(overdue)) > 0 &&
      performance.now() < timeout
    ) {
      await delay(500);
    }

    expect(await requests.countDocuments(overdue)).toBe(0);
    expect(
      await requests.countDocuments({ requestId: { $in: retained } }),
    ).toBe(retained.length);
    const active = await requests.findOne({
      email: activeEmail,
      current: true,
    });
    expect(active).toMatchObject({ status: 'pending' });
    expect(active).not.toHaveProperty('purgeAt');
    expect(
      (await auditEvents()).filter(({ target }) =>
        target ? targetIds.has(target.id) : false,
      ),
    ).toEqual(historyBefore);

    const { customers } = await responseData<ListCustomersResponse>(
      await call('user/customers?search=retention-'),
    );
    const internal = await responseData<InternalUser[]>(
      await call('user/internal'),
    );
    const rows = [...customers, ...internal];
    const resends = [
      {
        email: 'retention-sent-past@example.test',
        audience: 'customers',
        delivery: 'sent',
      },
      {
        email: 'retention-unstarted-past@example.test',
        audience: 'internal',
        delivery: 'failed',
      },
      { email: replacedEmail, audience: 'customers', delivery: 'failed' },
    ];

    for (const { email, audience, delivery } of resends) {
      const account = rows.find((row) => row.email === email);
      assert(account);
      expect(account).toMatchObject({
        status: 'pending',
        invitationDelivery: delivery,
      });
      expect((await resend(`user/${audience}/${account.userId}`)).status).toBe(
        200,
      );
    }
  }, 120_000);
});

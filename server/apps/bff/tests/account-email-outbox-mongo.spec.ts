import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { createServer, type AddressInfo } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';

import {
  type INestApplication,
  type INestMicroservice,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ClientGrpcProxy, type GrpcOptions } from '@nestjs/microservices';
import { MongooseModule } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { LoginTicket, OAuth2Client } from 'google-auth-library';
import { createConnection, mongo, type Connection } from 'mongoose';

import { firstValueFrom } from 'rxjs';

import {
  IDENTITY_SERVICE_NAME,
  type IdentityServiceClient,
} from '@common/interfaces/grpc/identity/v1/identity';
import { UserDestination } from '@common/schemas/user.schema';
import { AuthController } from '@bff/auth/controllers/auth.controller';
import { AccessTokenModule } from '@common/configuration/access-token.config';
import { UserGuard } from '@common/guards/user.guard';
import { PermissionGuard } from '@common/guards/permissions.guard';
import { ACCESS_TOKEN_USE } from '@common/constants/access-token.constants';
import { UserController } from '@bff/user/controllers/user.controller';
import { KafkaModule } from '@common/kafka';
import type { ListNotificationsResponse } from '@common/interfaces/grpc/notification/v1/notification';
import {
  describeNotifications,
  notificationFixture,
} from '@bff/test/fixtures/notification.fixture';
import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import { ROLE } from '@common/constants/enum/role.enum';
import { ExceptionInterceptor } from '@common/interceptors/exception.interceptor';
import { GrpcLoggingInterceptor } from '@common/interceptors/grpc-logging.interceptor';
import { HttpResponseInterceptor } from '@common/interceptors/http-response.interceptor';
import { AuditHistoryFixture } from '@bff/test/audit-history-fixture';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';
import { AuditOutboxPublisher } from '@identity/audit-outbox/services/audit-outbox.publisher';
import { auditKafkaModule } from '@bff/test/audit-kafka-fixture';
import { RoleDestination } from '@common/schemas/role.schema';
import { AuthModule } from '@identity/auth/auth.module';
import {
  NotificationOutboxModule,
  NotificationOutboxPublisher,
} from '@identity/notification-outbox/notification-outbox.module';
import { EmailOutboxPublisher } from '@identity/email-outbox/services/email-outbox.publisher';
import { NotificationModule } from '@notification/notification.module';

import { dropOutboxTestDatabases } from '@bff/test/outbox-mongo-fixture';

jest.mock(
  '@common/audit-delivery/topics',
  () => jest.requireActual('@bff/test/audit-kafka-fixture').topics,
);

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

describeWithMongo(
  'Account email outbox delivery through BFF and Identity',
  () => {
    let connection: Connection;
    let identity: INestMicroservice;
    let identityOptions: GrpcOptions;
    let notification: INestMicroservice;
    let notificationOptions: GrpcOptions;
    let identityClient: ClientGrpcProxy;
    let bff: INestApplication;
    const history = new AuditHistoryFixture(mongoUri);
    const dbName = `account_email_outbox_${randomUUID()}`;
    const provider = jest.fn<Promise<Response>, [RequestInit]>();
    const originalFetch = global.fetch;
    const keys = {
      RF_TOKEN_KEY: 'refresh-token-secret-for-account-outbox-test',
      PUBLIC_ORIGIN: 'https://accounts.example.test',
      GOOGLE_CLIENT_ID: 'account-email-outbox-test',
      ACCESS_TTL_SECONDS: 300,
      REFRESH_TTL_SECONDS: 3600,
    };
    let originalAccessKey: string | undefined;

    beforeAll(async () => {
      await history.start();
      originalAccessKey = process.env['AC_TOKEN_KEY'];
      process.env['AC_TOKEN_KEY'] =
        'access-token-secret-for-account-outbox-test';
      connection = await createConnection(mongoUri, { dbName }).asPromise();
      await connection
        .model(RoleDestination.name, RoleDestination.schema)
        .create({ name: ROLE.CLIENT });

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

      const identityEndpoint = { host: '127.0.0.1', port: await freePort() };
      identityOptions = grpcOptions(
        GRPC_SERVICES.IDENTITY_SERVICE,
        identityEndpoint,
      );
      identity = await startIdentity();

      identityClient = new ClientGrpcProxy(identityOptions.options);
      const bffModule = await Test.createTestingModule({
        controllers: [AuthController],
        providers: [
          { provide: GRPC_SERVICES.IDENTITY_SERVICE, useValue: identityClient },
        ],
      }).compile();
      bff = bffModule.createNestApplication({ logger: false });
      bff.setGlobalPrefix('api');
      bff.useGlobalPipes(new ValidationPipe({ transform: true }));
      bff.useGlobalInterceptors(
        new ExceptionInterceptor(),
        new HttpResponseInterceptor(),
      );
      await bff.listen(0, '127.0.0.1');
    }, 30_000);

    async function startIdentity(
      origin = keys.PUBLIC_ORIGIN,
      options = identityOptions,
    ) {
      const identityModule = await Test.createTestingModule({
        imports: [
          ConfigModule.forRoot({
            isGlobal: true,
            ignoreEnvFile: true,
            load: [
              () => ({
                AUTH_CONFIG: { ...keys, PUBLIC_ORIGIN: origin },
                GRPC_SERV: {
                  [GRPC_SERVICES.NOTIFICATION_SERVICE]: notificationOptions,
                  [GRPC_SERVICES.MEDIA_SERVICE]: grpcOptions(
                    GRPC_SERVICES.MEDIA_SERVICE,
                  ),
                  [GRPC_SERVICES.AUDIT_SERVICE]: grpcOptions(
                    GRPC_SERVICES.AUDIT_SERVICE,
                  ),
                },
              }),
            ],
          }),
          MongooseModule.forRoot(mongoUri, {
            dbName,
            heartbeatFrequencyMS: 60 * 60_000,
          }),
          auditKafkaModule('identity', options === identityOptions),
          AuthModule,
        ],
      }).compile();
      const service = identityModule.createNestMicroservice({
        ...options,
        logger: false,
      });
      service.useGlobalInterceptors(new GrpcLoggingInterceptor());
      const auditScheduler = jest
        .spyOn(service.get(AuditOutboxPublisher), 'onApplicationBootstrap')
        .mockImplementation(() => undefined);
      const scheduler = jest
        .spyOn(service.get(EmailOutboxPublisher), 'onApplicationBootstrap')
        .mockImplementation(() => undefined);

      try {
        await service.listen();
      } finally {
        scheduler.mockRestore();
        auditScheduler.mockRestore();
      }

      return service;
    }

    beforeEach(() => {
      provider.mockReset();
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
      await identity?.close();
      await notification?.close();
      await history.close();

      await connection?.close();
      await dropOutboxTestDatabases(mongoUri, [dbName]);

      if (originalAccessKey === undefined) {
        delete process.env['AC_TOKEN_KEY'];
      } else {
        process.env['AC_TOKEN_KEY'] = originalAccessKey;
      }
    });

    async function post(path: string, body: unknown) {
      return fetch(`${await bff.getUrl()}/api/auth/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    }

    async function waitFor(expectation: () => void) {
      for (let attempt = 0; attempt < 50; attempt++) {
        try {
          expectation();

          return;
        } catch {
          await delay(100);
        }
      }

      expectation();
    }

    async function emailResults(request: RequestInit) {
      const id = new Headers(request.headers).get('idempotency-key');
      assert(id);

      await waitForKafka(async () => {
        await identity.get(AuditOutboxPublisher).runDue();

        return (
          (await connection
            .collection('audit_outbox')
            .countDocuments({ 'event.target.id': id })) === 0
        );
      }, 20_000);

      return (await history.events(id)).filter(
        ({ target }) => target?.type === 'emailRequest',
      );
    }

    function deliveredLink(request: RequestInit) {
      return new URL(JSON.parse(String(request.body)).text.split('\n\n')[1]);
    }

    function verifyLink(link: URL) {
      return post('verify-email', {
        token: link.hash.slice(1),
        password: 'registration password fixture',
        fullName: 'Registration Fixture',
      });
    }

    function deliverDue() {
      return identity.get(EmailOutboxPublisher).runDue();
    }

    async function registerAccount(email: string) {
      provider.mockResolvedValueOnce(Response.json({ id: 'registered' }));
      expect((await post('register', { email })).status).toBe(200);
      await deliverDue();
      const request = provider.mock.lastCall?.[0];
      assert(request);
      expect((await verifyLink(deliveredLink(request))).status).toBe(200);
      provider.mockClear();
    }

    function resetLink(link: URL, password = 'reset password fixture') {
      return post('reset-password', { token: link.hash.slice(1), password });
    }

    function googleProfile(
      email: string,
      sub: string,
      options: { hd?: string } = {},
    ) {
      jest.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockImplementation(
        async () =>
          new LoginTicket(undefined, {
            iss: 'https://accounts.google.com',
            aud: keys.GOOGLE_CLIENT_ID,
            sub,
            email,
            email_verified: true,
            iat: Math.floor(Date.now() / 1000),
            exp: Math.floor(Date.now() / 1000) + 3600,
            ...options,
          }),
      );
    }

    function googleLogin(emailToken?: string) {
      return post('google', {
        credential: 'google-id-token-fixture',
        emailToken,
        locale: 'en',
      });
    }

    describeNotifications('account security notifications', () => {
      const inbox = notificationFixture({
        getService: () => identityClient.getService(IDENTITY_SERVICE_NAME),
      });
      let api: INestApplication;

      beforeAll(async () => {
        const http = await inbox.initialize();
        await inbox.serve();
        const module = await Test.createTestingModule({
          imports: [
            AccessTokenModule,
            MongooseModule.forRoot(mongoUri, { dbName }),
            NotificationOutboxModule,
            KafkaModule.forRoot({
              clientId: 'identity',
              brokers:
                process.env['NOTIFICATION_TEST_KAFKA_BROKERS']?.split(',') ??
                [],
              mode: 'PRODUCER',
            }),
          ],
          ...http,
          controllers: [...http.controllers, UserController],
          providers: [
            ...http.providers,
            {
              provide: GRPC_SERVICES.IDENTITY_SERVICE,
              useValue: identityClient,
            },
            PermissionGuard,
            UserGuard,
            NotificationOutboxPublisher,
          ],
        }).compile();

        api = module.createNestApplication({ logger: false });
        api.useGlobalGuards(api.get(UserGuard), api.get(PermissionGuard));
        api.useGlobalPipes(new ValidationPipe({ transform: true }));
        await api.listen(0, '127.0.0.1');
      }, 60000);

      afterAll(async () => {
        await api?.close();
        await inbox.close();
      }, 60000);

      async function access(response: Response) {
        expect(response.status).toBe(200);
        const { data } = (await response.json()) as {
          data: { accessToken: string };
        };

        return data.accessToken;
      }

      async function list(token: string) {
        const response = await fetch(`${await api.getUrl()}/notifications`, {
          headers: { authorization: `Bearer ${token}` },
        });
        expect(response.status).toBe(200);

        return response.json() as Promise<ListNotificationsResponse>;
      }

      it('transfers customer support once and hides history when the handler loses access', async () => {
        const users = connection.model(
          UserDestination.name,
          UserDestination.schema,
        );
        const roles = connection.model(RoleDestination.name);
        const clientRole = await roles.findOne({ name: ROLE.CLIENT }).orFail();
        const customer = await users.create({
          userId: randomUUID(),
          email: 'support-customer@example.test',
          fullName: 'Customer Example',
          roles: [clientRole._id],
          googleSubject: randomUUID(),
        });
        const permissions = [
          'UI:dashboard/customers',
          'customer.get_all',
          'customer.update',
        ];

        async function employee(name: string) {
          const role = await roles.create({ name, permissions });
          const userId = randomUUID();
          const user = await users.create({
            userId,
            email: name + '@example.test',
            fullName: name,
            roles: [role._id],
            googleSubject: randomUUID(),
          });
          const token = api.get(JwtService).sign(
            {
              sub: userId,
              profileId: user._id.toString(),
              roleId: role._id.toString(),
              roleName: name,
              permissions,
              tokenUse: ACCESS_TOKEN_USE,
            },
            { expiresIn: 240 },
          );

          return { userId, token, role };
        }

        const manager = await employee('manager');
        const a = await employee('handler-a');
        const b = await employee('handler-b');
        const path =
          (await api.getUrl()) + '/user/customers/' + customer.userId;
        const change = (body: object) =>
          fetch(path, {
            method: 'PATCH',
            headers: {
              authorization: 'Bearer ' + manager.token,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
          });
        expect((await change({ supportStaffId: randomUUID() })).status).toBe(
          409,
        );
        expect((await change({ supportStaffId: a.userId })).status).toBe(200);
        await waitForKafka(async () => (await list(a.token)).unreadCount === 1);
        expect((await list(a.token)).items).toMatchObject([
          {
            type: 'CUSTOMER_SUPPORT_ASSIGNED',
            target: { kind: 'CUSTOMER', id: customer.userId },
            data: { name: 'Customer Example' },
          },
        ]);
        expect(
          (
            await fetch(path, {
              headers: { authorization: 'Bearer ' + a.token },
            })
          ).status,
        ).toBe(200);
        expect((await change({ supportStaffId: a.userId })).status).toBe(200);
        expect((await change({ fullName: 'Updated Customer' })).status).toBe(
          200,
        );
        expect((await change({ supportStaffId: b.userId })).status).toBe(200);
        await waitForKafka(async () => (await list(b.token)).unreadCount === 1);
        expect(await list(a.token)).toMatchObject({
          total: 1,
          unreadCount: 0,
          items: [{ data: { workStatus: 'TRANSFERRED' } }],
        });
        expect((await change({ supportStaffId: manager.userId })).status).toBe(
          200,
        );
        await waitForKafka(async () => (await list(b.token)).unreadCount === 0);
        expect((await list(manager.token)).total).toBe(0);
        await roles.updateOne(
          { _id: a.role._id },
          { $set: { permissions: ['UI:dashboard/customers'] } },
        );
        expect((await list(a.token)).total).toBe(0);
      }, 60000);

      it('notifies an existing account once when linked, excluding later sign-ins and rejected links', async () => {
        const email = 'linked-owner@gmail.com';
        await registerAccount(email);
        googleProfile(email, 'google-owner');
        const original = await access(await googleLogin());
        const next = await access(await googleLogin());
        googleProfile(email, 'rejected-other-subject');
        expect((await googleLogin()).status).toBe(409);

        await waitForKafka(async () => (await list(next)).unreadCount === 1);
        const { sub } = new JwtService().decode<{ sub: string }>(original);
        expect((await list(original)).items).toEqual([
          {
            id: expect.any(String),
            type: 'GOOGLE_LINKED',
            priority: 'NORMAL',
            occurredAt: expect.any(String),
            readAt: null,
            target: { kind: 'ACCOUNT', id: sub },
            data: {},
          },
        ]);
      }, 30000);

      it('notifies only the owner after a successful reset, once per saved password', async () => {
        const email = 'reset-owner@example.test';
        await registerAccount(email);
        const original = await access(
          await post('login', {
            email,
            password: 'registration password fixture',
          }),
        );
        provider.mockResolvedValueOnce(Response.json({ id: 'reset' }));
        expect((await post('forgot-password', { email })).status).toBe(200);
        await deliverDue();
        const link = deliveredLink(provider.mock.calls[0][0]);

        expect(
          (
            await post('reset-password', {
              token: 'invalid',
              password: 'reset password fixture',
            })
          ).status,
        ).toBe(400);
        expect((await list(original)).total).toBe(0);
        expect((await resetLink(link)).status).toBe(200);
        expect((await resetLink(link)).status).toBe(400);
        const owner = await access(
          await post('login', { email, password: 'reset password fixture' }),
        );
        await waitForKafka(async () => (await list(owner)).unreadCount === 1);

        const { sub } = new JwtService().decode<{ sub: string }>(owner);
        expect((await list(owner)).items).toEqual([
          {
            id: expect.any(String),
            type: 'PASSWORD_CHANGED',
            priority: 'NORMAL',
            occurredAt: expect.any(String),
            readAt: null,
            target: { kind: 'ACCOUNT', id: sub },
            data: {},
          },
        ]);
        googleProfile('other-owner@gmail.com', 'other-subject');
        const stranger = await access(await googleLogin());
        expect((await list(stranger)).total).toBe(0);
      }, 30000);
    });

    it.each([
      ['past the start deadline', [0, 15 * 60_000 + 1], 1],
      ['after six failures', [0, 10_000, 20_000, 40_000, 70_000, 200_000], 6],
    ] as const)(
      'ends an unsent request %s even while the account lookup keeps failing',
      async (_, advances, expectedReads) => {
        let clock = Date.now();
        jest.spyOn(Date, 'now').mockImplementation(() => clock);
        const email = 'outbox-pre-send-' + randomUUID() + '@example.test';
        expect((await post('register', { email })).status).toBe(200);

        const findOne = mongo.Collection.prototype.findOne;
        let reads = 0;
        jest
          .spyOn(mongo.Collection.prototype, 'findOne')
          .mockImplementation(function (
            this: InstanceType<typeof mongo.Collection>,
            ...args
          ) {
            if (this.namespace === dbName + '.users') {
              reads++;

              return Promise.reject(new Error('Account lookup unavailable'));
            }

            return Reflect.apply(findOne, this, args);
          });

        for (const advance of advances) {
          clock += advance;
          await deliverDue();
        }

        expect(reads).toBe(expectedReads);
        expect(provider).not.toHaveBeenCalled();
        expect(
          await connection.collection('email_outbox').findOne({ email }),
        ).toMatchObject({
          status: 'failed',
          purgeAt: new Date(clock + 30 * 24 * 60 * 60_000),
        });
      },
      15_000,
    );

    it('accepts a password reset during a provider outage and applies the retried link once', async () => {
      let clock = Date.now();
      jest.spyOn(Date, 'now').mockImplementation(() => clock);
      const email = 'reset-outage@example.test';
      await registerAccount(email);
      provider
        .mockResolvedValueOnce(new Response(null, { status: 503 }))
        .mockImplementation(async () => Response.json({ id: 'recovered' }));

      const missing = await post('forgot-password', {
        email: 'missing-for-reset@example.test',
      });
      const input = { email, locale: 'en' };
      const accepted = await post('forgot-password', input);
      expect(missing.status).toBe(200);
      expect(accepted.status).toBe(200);
      expect(await accepted.json()).toEqual(await missing.json());
      expect(provider).not.toHaveBeenCalled();

      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(1);
      clock += 60_000;
      expect((await post('forgot-password', input)).status).toBe(200);
      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(2);

      const [first, retry] = provider.mock.calls.map(([request]) => request);
      expect(retry.body).toBe(first.body);
      expect(new Headers(retry.headers).get('idempotency-key')).toBe(
        new Headers(first.headers).get('idempotency-key'),
      );

      expect(await emailResults(retry)).toEqual([]);

      const link = deliveredLink(retry);
      expect(link.pathname).toBe('/en/auth/reset-password');
      const passwords = ['first reset fixture', 'second reset fixture'];
      const redemptions = await Promise.all(
        passwords.map((password) => resetLink(link, password)),
      );
      expect(redemptions.map(({ status }) => status).sort()).toEqual([
        200, 400,
      ]);
      const logins = await Promise.all(
        passwords.map((password) => post('login', { email, password })),
      );
      expect(logins.map(({ status }) => status)).toEqual(
        redemptions.map(({ status }) => (status === 200 ? 200 : 401)),
      );
    }, 30_000);

    it.each([
      ['lockedAt', 'reset-locked'],
      ['deletedAt', 'reset-deleted'],
    ])(
      'rejects the reset link and skips the retry after %s changes',
      async (field, localPart) => {
        let clock = Date.now();
        jest.spyOn(Date, 'now').mockImplementation(() => clock);
        const email = `${localPart}@example.test`;
        await registerAccount(email);
        provider.mockResolvedValueOnce(new Response(null, { status: 503 }));

        expect((await post('forgot-password', { email })).status).toBe(200);
        await deliverDue();
        expect(provider).toHaveBeenCalledTimes(1);
        const link = deliveredLink(provider.mock.calls[0][0]);
        await connection
          .collection('users')
          .updateOne({ email }, { $set: { [field]: new Date() } });

        clock += 60_000;
        expect((await post('forgot-password', { email })).status).toBe(200);
        expect((await resetLink(link)).status).toBe(400);
        await deliverDue();
        expect(provider).toHaveBeenCalledTimes(1);
      },
      15_000,
    );

    it('stops trying the old email when its pending link has already changed the password', async () => {
      let clock = Date.now();
      jest.spyOn(Date, 'now').mockImplementation(() => clock);
      const email = 'reset-used-pending@example.test';
      await registerAccount(email);
      provider.mockRejectedValueOnce(
        new Error('Provider acknowledgement lost'),
      );

      expect((await post('forgot-password', { email })).status).toBe(200);
      await deliverDue();
      const link = deliveredLink(provider.mock.calls[0][0]);
      const database = connection.db;
      assert(database);
      const requests = database.collection('email_outbox');
      const request = { action: 'reset-password', email, current: true };
      expect(await requests.findOne(request)).toMatchObject({
        status: 'pending',
        encryptedPayload: expect.any(String),
      });

      expect((await resetLink(link)).status).toBe(200);
      const cancelled = await requests.findOne(request);
      expect(cancelled).toMatchObject({
        status: 'cancelled',
        purgeAt: new Date(clock + 604_800_000),
      });
      expect(cancelled).not.toHaveProperty('encryptedPayload');
      clock += 6000;
      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(1);
      expect((await resetLink(link)).status).toBe(400);
    }, 15_000);

    it('keeps only the replacement link valid after a former worker acknowledges late', async () => {
      let clock = Date.now();
      jest.spyOn(Date, 'now').mockImplementation(() => clock);
      const input = { email: 'reset-late-ack@example.test' };
      await registerAccount(input.email);
      let acknowledge!: (response: Response) => void;
      const firstResponse = new Promise<Response>((resolve) => {
        acknowledge = resolve;
      });
      provider
        .mockReturnValueOnce(firstResponse)
        .mockResolvedValueOnce(new Response(null, { status: 400 }))
        .mockImplementation(async () => Response.json({ id: 'new-reset' }));

      expect((await post('forgot-password', input)).status).toBe(200);
      const firstRun = deliverDue();
      let second: INestMicroservice | undefined;

      try {
        await waitFor(() => expect(provider).toHaveBeenCalledTimes(1));
        const old = provider.mock.calls[0][0];
        const endpoint = { host: '127.0.0.1', port: await freePort() };
        second = await startIdentity(
          keys.PUBLIC_ORIGIN,
          grpcOptions(GRPC_SERVICES.IDENTITY_SERVICE, endpoint),
        );

        clock += 31_000;
        const worker = second.get(EmailOutboxPublisher);
        await worker.runDue();
        expect(provider).toHaveBeenCalledTimes(2);
        expect(provider.mock.calls[1][0].body).toBe(old.body);

        clock += 28_999;
        expect((await post('forgot-password', input)).status).toBe(200);
        await worker.runDue();
        expect(provider).toHaveBeenCalledTimes(2);

        clock += 1;
        expect((await post('forgot-password', input)).status).toBe(200);
        acknowledge(Response.json({ id: 'old-reset' }));
        await firstRun;
        expect((await resetLink(deliveredLink(old))).status).toBe(400);

        await worker.runDue();
        expect(provider).toHaveBeenCalledTimes(3);
        const replacement = provider.mock.calls[2][0];
        expect(
          new Headers(replacement.headers).get('idempotency-key'),
        ).not.toBe(new Headers(old.headers).get('idempotency-key'));
        expect((await resetLink(deliveredLink(replacement))).status).toBe(200);
      } finally {
        acknowledge(Response.json({ id: 'cleanup' }));
        await firstRun;
        await second?.close();
      }
    }, 15_000);

    it('expires a reset link 30 minutes after the first send even when its retry succeeds later', async () => {
      let clock = Date.now();
      jest.spyOn(Date, 'now').mockImplementation(() => clock);
      const email = 'reset-expired@example.test';
      await registerAccount(email);
      provider
        .mockResolvedValueOnce(new Response(null, { status: 503 }))
        .mockResolvedValueOnce(Response.json({ id: 'sent-after-retry' }));

      expect((await post('forgot-password', { email })).status).toBe(200);
      clock += 10 * 60_000;
      await deliverDue();
      clock += 20 * 60_000;
      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(2);

      clock += 10 * 60_000;
      expect(
        (await resetLink(deliveredLink(provider.mock.calls[1][0]))).status,
      ).toBe(400);
    }, 15_000);

    it('accepts a legacy reset link until a new outbox request supersedes it', async () => {
      const email = 'reset-legacy@example.test';
      await registerAccount(email);
      const jwt = new JwtService();
      const secret = createHmac('sha256', keys.RF_TOKEN_KEY)
        .update('identity/email-actions/v1')
        .digest();

      async function legacyResetToken() {
        const user = await connection.collection('users').findOne<{
          _id: { toHexString(): string };
          credentialVersion?: string;
        }>({ email });
        assert(user);

        return jwt.signAsync(
          { version: user.credentialVersion ?? '', jti: randomUUID() },
          {
            algorithm: 'HS256',
            audience: 'reset-password',
            expiresIn: 1800,
            issuer: 'identity',
            secret,
            subject: user._id.toHexString(),
          },
        );
      }

      const password = 'legacy reset fixture';
      const original = await legacyResetToken();
      expect(
        (await post('reset-password', { token: original, password })).status,
      ).toBe(200);
      expect(
        (await post('reset-password', { token: original, password })).status,
      ).toBe(400);

      const replaced = await legacyResetToken();
      expect((await post('forgot-password', { email })).status).toBe(200);
      expect(
        (await post('reset-password', { token: replaced, password })).status,
      ).toBe(400);
      provider.mockResolvedValueOnce(Response.json({ id: 'after-legacy' }));
      await deliverDue();
      expect(
        (await resetLink(deliveredLink(provider.mock.calls[0][0]))).status,
      ).toBe(200);
    }, 15_000);

    it('records the invitation result against the mail request', async () => {
      const role = await connection
        .model(RoleDestination.name)
        .create({ name: ROLE.ADMINISTRATOR });
      const admin = await connection
        .model(UserDestination.name, UserDestination.schema)
        .create({
          email: 'admin@example.test',
          fullName: 'Invitation Admin',
          userId: randomUUID(),
          roles: [role._id],
        });
      const client = identityClient.getService<IdentityServiceClient>(
        IDENTITY_SERVICE_NAME,
      );
      provider.mockResolvedValueOnce(Response.json({ id: 'accepted' }));

      await firstValueFrom(
        client.inviteCustomer({
          actorUserId: admin.userId,
          fullName: 'Invited Customer',
          email: 'invited@example.test',
          locale: 'vi',
        }),
      );
      await deliverDue();

      expect(await emailResults(provider.mock.calls[0][0])).toMatchObject([
        {
          action: 'email.sent',
          changes: {
            details: {
              fields: [{ name: 'purpose', after: 'accept-invitation' }],
            },
          },
        },
      ]);
    }, 30_000);

    it('guides Google sign-in during a provider outage and redeems the retried email only once', async () => {
      let clock = Date.now();
      jest.spyOn(Date, 'now').mockImplementation(() => clock);
      googleProfile('google-outage@example.test', 'google-outage');
      provider
        .mockResolvedValueOnce(new Response(null, { status: 503 }))
        .mockImplementation(async () => Response.json({ id: 'accepted' }));

      const confirmation = await googleLogin();
      expect(confirmation.status).toBe(403);
      expect(await confirmation.json()).toMatchObject({
        message: 'GOOGLE_EMAIL_CONFIRMATION_REQUIRED',
      });

      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(1);
      clock += 60_000;
      expect((await googleLogin()).status).toBe(403);
      await deliverDue();

      expect(provider).toHaveBeenCalledTimes(2);
      const [first, second] = provider.mock.calls.map(([request]) => request);
      expect(new Headers(first.headers).get('idempotency-key')).toBe(
        new Headers(second.headers).get('idempotency-key'),
      );
      expect(first.body).toBe(second.body);

      const results = await emailResults(second);
      expect(results).toMatchObject([
        {
          action: 'email.sent',
          actor: { type: 'system' },
          target: { id: new Headers(first.headers).get('idempotency-key') },
          changes: {
            details: { fields: [{ name: 'purpose', after: 'verify-google' }] },
          },
        },
      ]);

      const link = deliveredLink(second);
      expect(link.pathname).toBe('/en/auth/verify-google');

      for (const secret of [
        'google-outage',
        link.origin,
        link.hash.slice(1),
        JSON.parse(String(second.body)).subject,
      ]) {
        expect(JSON.stringify(results)).not.toContain(secret);
      }

      const token = link.hash.slice(1);
      const redemptions = await Promise.all([
        googleLogin(token),
        googleLogin(token),
      ]);
      expect(redemptions.map((response) => response.status).sort()).toEqual([
        200, 400,
      ]);
      expect((await googleLogin()).status).toBe(200);
    }, 30_000);

    it('only accepts the latest link with the matching Google account and email', async () => {
      let clock = Date.now();
      jest.spyOn(Date, 'now').mockImplementation(() => clock);
      const email = 'google-resend@example.test';
      googleProfile(email, 'google-resend');
      provider.mockImplementation(async () => Response.json({ id: 'sent' }));

      expect((await googleLogin()).status).toBe(403);
      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(1);
      const oldToken = deliveredLink(provider.mock.calls[0][0]).hash.slice(1);

      clock += 59_000;
      expect((await googleLogin()).status).toBe(403);
      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(1);

      clock += 1000;
      expect((await googleLogin()).status).toBe(403);
      expect((await googleLogin(oldToken)).status).toBe(400);
      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(2);
      const token = deliveredLink(provider.mock.calls[1][0]).hash.slice(1);

      googleProfile(email, 'different-google-subject');
      expect((await googleLogin(token)).status).toBe(400);
      googleProfile('different-email@example.test', 'google-resend');
      expect((await googleLogin(token)).status).toBe(400);
      googleProfile(email, 'google-resend');
      expect((await googleLogin(token)).status).toBe(200);
    }, 15_000);

    it('stops retrying an expired Google link and leaves it unusable', async () => {
      let clock = Date.now();
      jest.spyOn(Date, 'now').mockImplementation(() => clock);
      googleProfile('google-expired@example.test', 'google-expired');
      provider.mockResolvedValueOnce(new Response(null, { status: 503 }));

      expect((await googleLogin()).status).toBe(403);
      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(1);
      const token = deliveredLink(provider.mock.calls[0][0]).hash.slice(1);

      clock += 30 * 60_000;
      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(1);
      expect((await googleLogin(token)).status).toBe(400);
    }, 15_000);

    it('links Google to an existing verified password profile and preserves its session identity', async () => {
      const email = 'google-link@example.test';
      const password = 'registration password fixture';
      const login = () => post('login', { email, password });
      const sessionSubject = async (response: Response) => {
        expect(response.status).toBe(200);
        const { data } = (await response.json()) as {
          data: { accessToken: string };
        };
        const payload = Buffer.from(
          data.accessToken.split('.')[1],
          'base64url',
        );

        return JSON.parse(payload.toString()).sub;
      };
      provider.mockImplementation(async () => Response.json({ id: 'sent' }));

      expect((await post('register', { email })).status).toBe(200);
      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(1);
      expect(
        (await verifyLink(deliveredLink(provider.mock.calls[0][0]))).status,
      ).toBe(200);
      const originalProfile = await sessionSubject(await login());
      expect(originalProfile).toEqual(expect.any(String));

      googleProfile(email, 'google-link');
      expect((await googleLogin()).status).toBe(403);
      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(2);
      const token = deliveredLink(provider.mock.calls[1][0]).hash.slice(1);
      expect(await sessionSubject(await googleLogin(token))).toBe(
        originalProfile,
      );
      expect(await sessionSubject(await googleLogin())).toBe(originalProfile);
      expect(await sessionSubject(await login())).toBe(originalProfile);
    }, 15_000);

    it.each([
      ['lockedAt', 'google-locked'],
      ['deletedAt', 'google-deleted'],
    ])(
      'skips a retry after the Google email profile changes %s',
      async (field, subject) => {
        let clock = Date.now();
        jest.spyOn(Date, 'now').mockImplementation(() => clock);
        const email = `${subject}@example.test`;
        provider
          .mockResolvedValueOnce(Response.json({ id: 'registration-ok' }))
          .mockResolvedValueOnce(new Response(null, { status: 503 }));

        expect((await post('register', { email })).status).toBe(200);
        await deliverDue();
        const registration = deliveredLink(provider.mock.calls[0][0]);
        expect((await verifyLink(registration)).status).toBe(200);

        googleProfile(email, subject);
        expect((await googleLogin()).status).toBe(403);
        await deliverDue();
        expect(provider).toHaveBeenCalledTimes(2);
        const token = deliveredLink(provider.mock.calls[1][0]).hash.slice(1);
        await connection
          .collection('users')
          .updateOne({ email }, { $set: { [field]: new Date() } });

        clock += 6000;
        await deliverDue();
        expect(provider).toHaveBeenCalledTimes(2);
        expect((await googleLogin(token)).status).toBe(400);
      },
      15_000,
    );

    it.each([
      ['google-direct@gmail.com', 'google-gmail', undefined],
      ['google-direct@example.com', 'google-workspace', 'example.com'],
    ])(
      'signs in an authoritative Google address without a confirmation email',
      async (email, subject, hd) => {
        googleProfile(email, subject, { hd });

        expect((await googleLogin()).status).toBe(200);
        await deliverDue();
        expect(provider).not.toHaveBeenCalled();
      },
    );

    it('accepts registration during a provider outage and verifies the recovered link', async () => {
      let clock = Date.now();
      jest.spyOn(Date, 'now').mockImplementation(() => clock);
      provider
        .mockResolvedValueOnce(new Response('', { status: 503 }))
        .mockImplementation(async () => Response.json({ id: 'accepted' }));
      const input = { email: 'durable@example.test', locale: 'en' };

      expect((await post('register', input)).status).toBe(200);
      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(1);
      clock += 60_000;
      expect((await post('register', input)).status).toBe(200);
      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(2);

      const [first, retry] = provider.mock.calls.map(([request]) => request);
      expect(retry.body).toBe(first.body);
      expect(new Headers(retry.headers).get('idempotency-key')).toBe(
        new Headers(first.headers).get('idempotency-key'),
      );
      expect((await verifyLink(deliveredLink(retry))).status).toBe(200);
    }, 15_000);

    it('accepts only one concurrent resend and immediately rejects the prior link', async () => {
      let clock = Date.now();
      jest.spyOn(Date, 'now').mockImplementation(() => clock);
      provider.mockImplementation(async () =>
        Response.json({ id: 'accepted' }),
      );
      const input = { email: 'resend@example.test', locale: 'en' };

      const initial = await Promise.all([
        post('register', input),
        post('register', { ...input, email: 'RESEND@example.test' }),
      ]);
      expect(initial.map(({ status }) => status)).toEqual([200, 200]);
      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(1);
      const old = provider.mock.calls[0][0];
      expect((await post('register', input)).status).toBe(200);
      expect(provider).toHaveBeenCalledTimes(1);

      clock += 60_000;
      const resends = await Promise.all([
        post('register', input),
        post('register', { ...input, email: 'RESEND@example.test' }),
      ]);
      expect(resends.map(({ status }) => status)).toEqual([200, 200]);
      expect((await verifyLink(deliveredLink(old))).status).toBe(400);
      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(2);

      const revised = provider.mock.calls[1][0];
      expect(new Headers(revised.headers).get('idempotency-key')).not.toBe(
        new Headers(old.headers).get('idempotency-key'),
      );
      expect(deliveredLink(revised).href).not.toBe(deliveredLink(old).href);
      expect((await verifyLink(deliveredLink(revised))).status).toBe(200);
    }, 15_000);

    it('redelivers an accepted email after its acknowledgement was lost and Identity restarted', async () => {
      let clock = Date.now();
      jest.spyOn(Date, 'now').mockImplementation(() => clock);
      const accepted = new Map<string | null, unknown>();
      provider.mockImplementation(async (request) => {
        const key = new Headers(request.headers).get('idempotency-key');

        if (accepted.has(key)) {
          expect(request.body).toBe(accepted.get(key));

          return Response.json({ id: 'accepted-before-crash' });
        }

        accepted.set(key, request.body);
        throw new Error('Provider acknowledgement lost');
      });

      expect(
        (await post('register', { email: 'restart@example.test' })).status,
      ).toBe(200);
      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(1);
      await identity.close();
      clock += 6000;
      identity = await startIdentity('https://changed-origin.example.test');
      await deliverDue();

      expect(provider).toHaveBeenCalledTimes(2);
      expect(accepted.size).toBe(1);
      const [original, retry] = provider.mock.calls.map(([request]) => request);
      expect(deliveredLink(retry).href).toBe(deliveredLink(original).href);
      expect((await verifyLink(deliveredLink(retry))).status).toBe(200);
    }, 15_000);

    it('keeps retrying the same request when a former worker acknowledges after losing its lease', async () => {
      let clock = Date.now();
      jest.spyOn(Date, 'now').mockImplementation(() => clock);
      let acknowledge!: (response: Response) => void;
      const firstResponse = new Promise<Response>((resolve) => {
        acknowledge = resolve;
      });
      provider
        .mockReturnValueOnce(firstResponse)
        .mockResolvedValueOnce(new Response(null, { status: 503 }))
        .mockImplementation(async () => Response.json({ id: 'accepted' }));
      const input = { email: 'takeover@example.test' };
      const endpoint = { host: '127.0.0.1', port: await freePort() };
      let second: INestMicroservice | undefined;

      expect((await post('register', input)).status).toBe(200);
      const firstRun = deliverDue();

      try {
        await waitFor(() => expect(provider).toHaveBeenCalledTimes(1));
        second = await startIdentity(
          keys.PUBLIC_ORIGIN,
          grpcOptions(GRPC_SERVICES.IDENTITY_SERVICE, endpoint),
        );
        clock += 31_000;
        await second.get(EmailOutboxPublisher).runDue();

        expect(provider).toHaveBeenCalledTimes(2);
        acknowledge(Response.json({ id: 'acknowledged-by-old-worker' }));
        await firstRun;
        clock += 30_000;
        expect((await post('register', input)).status).toBe(200);
        await deliverDue();

        expect(provider).toHaveBeenCalledTimes(3);
        const deliveryKeys = provider.mock.calls.map(([request]) =>
          new Headers(request.headers).get('idempotency-key'),
        );
        expect(new Set(deliveryKeys).size).toBe(1);
      } finally {
        acknowledge(Response.json({ id: 'late-cleanup' }));
        await firstRun;
        await second?.close();
      }
    }, 15_000);

    it('stops after six failed attempts and allows a fresh request', async () => {
      let clock = Date.now();
      jest.spyOn(Date, 'now').mockImplementation(() => clock);
      provider.mockImplementation(
        async () => new Response(null, { status: 503 }),
      );
      const input = { email: 'exhausted@example.test' };

      expect((await post('register', input)).status).toBe(200);
      await deliverDue();

      for (const retryDelay of [60_000, 17_000, 34_000, 67_000, 199_000]) {
        clock += retryDelay;
        expect((await post('register', input)).status).toBe(200);
        await deliverDue();
      }

      clock += 200_000;
      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(6);
      const keys = provider.mock.calls.map(([request]) =>
        new Headers(request.headers).get('idempotency-key'),
      );
      expect(new Set(keys).size).toBe(1);

      provider.mockImplementation(async () =>
        Response.json({ id: 'accepted' }),
      );
      expect((await post('register', input)).status).toBe(200);
      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(7);
      expect(
        new Headers(provider.mock.calls[6][0].headers).get('idempotency-key'),
      ).not.toBe(keys[0]);

      expect(await emailResults(provider.mock.calls[0][0])).toMatchObject([
        {
          action: 'email.failed',
          target: { id: keys[0] },
          changes: {
            details: { fields: [{ name: 'purpose', after: 'verify-email' }] },
          },
        },
      ]);
      expect(await emailResults(provider.mock.calls[6][0])).toMatchObject([
        {
          action: 'email.sent',
        },
      ]);
    }, 30_000);

    it('retries a concurrent provider acknowledgement and stops on an incompatible payload', async () => {
      let clock = Date.now();
      jest.spyOn(Date, 'now').mockImplementation(() => clock);
      provider
        .mockResolvedValueOnce(
          Response.json(
            { name: 'concurrent_idempotent_requests' },
            { status: 409 },
          ),
        )
        .mockResolvedValueOnce(
          Response.json(
            { name: 'invalid_idempotent_request' },
            { status: 409 },
          ),
        );
      const input = { email: 'provider-conflict@example.test' };

      expect((await post('register', input)).status).toBe(200);
      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(1);
      clock += 6000;
      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(2);
      clock += 60_000;
      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(2);
    });

    it('expires a deferred request and starts link validity at its first delivery attempt', async () => {
      let clock = Date.now();
      jest.spyOn(Date, 'now').mockImplementation(() => clock);
      provider.mockImplementation(
        async () => new Response(null, { status: 503 }),
      );
      const old = { email: 'unstarted@example.test' };
      const fresh = { email: 'link-window@example.test' };
      const expiring = { email: 'expired-link@example.test' };

      expect((await post('register', old)).status).toBe(200);
      clock += 700_000;
      expect((await post('register', fresh)).status).toBe(200);
      expect((await post('register', expiring)).status).toBe(200);
      clock += 300_000;
      await deliverDue();

      expect(provider).toHaveBeenCalledTimes(2);
      const received = new Map(
        provider.mock.calls.map(([request]) => [
          JSON.parse(String(request.body)).to,
          deliveredLink(request),
        ]),
      );
      expect([...received.keys()].sort()).toEqual([
        expiring.email,
        fresh.email,
      ]);
      const validLink = received.get(fresh.email);
      const expiredLink = received.get(expiring.email);
      assert(validLink && expiredLink);

      clock += 29 * 60_000;
      expect((await verifyLink(validLink)).status).toBe(200);
      await deliverDue();
      const attemptsBeforeExpiry = provider.mock.calls.length;

      clock += 60_000;
      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(attemptsBeforeExpiry);
      expect((await verifyLink(expiredLink)).status).toBe(400);

      provider.mockImplementation(async () =>
        Response.json({ id: 'new-email' }),
      );
      expect((await post('register', old)).status).toBe(200);
      await deliverDue();
      expect(provider).toHaveBeenCalledTimes(attemptsBeforeExpiry + 1);
    });
  },
);

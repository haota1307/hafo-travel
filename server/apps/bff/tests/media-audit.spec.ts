import { randomBytes, randomUUID } from 'node:crypto';
import { createServer, type AddressInfo } from 'node:net';

import {
  type INestApplication,
  type INestMicroservice,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import type { GrpcOptions } from '@nestjs/microservices';
import { Test } from '@nestjs/testing';

import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import {
  ACCESS_TOKEN_AUDIENCE,
  ACCESS_TOKEN_ISSUER,
  ACCESS_TOKEN_MAX_AGE_SECONDS,
  ACCESS_TOKEN_USE,
} from '@common/constants/access-token.constants';

import { PERMISSION } from '@common/constants/enum/role.enum';

import { PermissionGuard } from '@common/guards/permissions.guard';
import { UserGuard } from '@common/guards/user.guard';
import { ExceptionInterceptor } from '@common/interceptors/exception.interceptor';
import { HttpResponseInterceptor } from '@common/interceptors/http-response.interceptor';

import { getConnectionToken, MongooseModule } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import type { AuditOutbox } from '@common/schemas/audit-outbox.schema';
import { GrpcLoggingInterceptor } from '@common/interceptors/grpc-logging.interceptor';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';
import { AuditHistoryFixture } from '@bff/test/audit-history-fixture';
import { auditKafkaModule } from '@bff/test/audit-kafka-fixture';
import { dropOutboxTestDatabases } from '@bff/test/outbox-mongo-fixture';
import { MediaModule as MediaRpcModule } from '@media/media.module';
import { CloudinaryProvider } from '@media/providers/cloudinary.provider';
import { LoggerMiddleware } from '@common/middlewares/logger.middleware';

import { MediaModule } from '@bff/media/media.module';

async function freePort() {
  const server = createServer();

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address() as AddressInfo;
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );

  return port;
}

jest.mock(
  '@common/audit-delivery/topics',
  () => jest.requireActual('@bff/test/audit-kafka-fixture').topics,
);

const mongoUri = process.env['OUTBOX_TEST_MONGODB_URL'] ?? '';
const describeAudit = mongoUri ? describe : describe.skip;

describeAudit('Media confirmation audit through BFF', () => {
  const history = new AuditHistoryFixture(mongoUri);
  const dbName = 'audit_outbox_test_' + randomUUID();
  let connection: Connection;
  const provider = {
    createUpload: () => ({
      fields: { signature: 'private-signature', api_key: 'private-key' },
      uploadUrl: 'https://example.com/upload',
      expiresAt: new Date().toISOString(),
    }),
    getImage: jest.fn().mockResolvedValue({
      assetId: 'private-provider-id',
      url: 'https://example.com/private-url.png',
      bytes: 512,
      format: 'png',
      width: 80,
      height: 60,
    }),
  };
  const actorUserId = 'media-uploader';
  const profileId = '68a3f2f1b3e811435a8ad006';
  let rpcApp: INestMicroservice;
  let app: INestApplication;
  let baseUrl: string;
  let token: string;

  function issueAccessToken(permissions: PERMISSION[]) {
    return app.get(JwtService).sign({
      sub: actorUserId,
      profileId,
      roleId: '507f1f77bcf86cd799439011',
      roleName: 'operator',
      tokenUse: ACCESS_TOKEN_USE,
      permissions,
    });
  }

  function request(path: string, method: 'GET' | 'POST', body?: object) {
    const headers = new Headers();

    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    if (body) {
      headers.set('Content-Type', 'application/json');
    }

    return fetch(`${baseUrl}/api/media/${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  async function start(enabled: boolean) {
    const options = grpcOptions(GRPC_SERVICES.MEDIA_SERVICE, {
      host: '127.0.0.1',
      port: await freePort(),
    });
    const service = await Test.createTestingModule({
      imports: [
        auditKafkaModule('media', enabled),
        MongooseModule.forRoot(mongoUri, { dbName }),
        MediaRpcModule,
      ],
    })
      .overrideProvider(CloudinaryProvider)
      .useValue(provider)
      .compile();
    connection = service.get(getConnectionToken());
    rpcApp = service.createNestMicroservice<GrpcOptions>({
      ...options,
      logger: false,
    });
    rpcApp.useGlobalInterceptors(new GrpcLoggingInterceptor());
    await rpcApp.listen();

    const gateway = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({ GRPC_SERV: { [GRPC_SERVICES.MEDIA_SERVICE]: options } }),
          ],
        }),
        JwtModule.register({
          secret: randomBytes(32).toString('hex'),
          signOptions: {
            algorithm: 'HS256',
            issuer: ACCESS_TOKEN_ISSUER,
            audience: ACCESS_TOKEN_AUDIENCE,
            expiresIn: ACCESS_TOKEN_MAX_AGE_SECONDS,
          },
          verifyOptions: {
            algorithms: ['HS256'],
            issuer: ACCESS_TOKEN_ISSUER,
            audience: ACCESS_TOKEN_AUDIENCE,
          },
        }),
        MediaModule,
      ],
      providers: [
        { provide: APP_GUARD, useClass: UserGuard },
        { provide: APP_GUARD, useClass: PermissionGuard },
      ],
    }).compile();
    app = gateway.createNestApplication({ logger: false });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    app.useGlobalInterceptors(
      new ExceptionInterceptor(),
      new HttpResponseInterceptor(),
    );
    const middleware = new LoggerMiddleware();
    app.use(middleware.use.bind(middleware));

    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();

    token = issueAccessToken([
      PERMISSION.MEDIA_UPLOAD,
      PERMISSION.MEDIA_GET_BY_ID,
    ]);
  }

  beforeAll(async () => {
    await history.start();
    await start(false);
  }, 40000);

  async function stop() {
    await app?.close();
    await rpcApp?.close();
  }

  afterAll(async () => {
    await stop();
    await history.close();
    await dropOutboxTestDatabases(mongoUri, [dbName]);
  }, 30000);

  it('keeps the image pending when the outbox rejects the write', async () => {
    const upload = await request('uploads', 'POST', {
      mimeType: 'image/png',
      bytes: 512,
    });

    expect(upload.status).toBe(201);

    const {
      data: { mediaId },
    } = (await upload.json()) as { data: { mediaId: string } };
    const database = connection.getClient().db(dbName);

    await database.command({
      collMod: 'audit_outbox',
      validator: { 'event.target.id': { $ne: mediaId } },
    });

    try {
      expect(
        (await request('uploads/' + mediaId + '/confirm', 'POST')).ok,
      ).toBe(false);
      expect((await request(mediaId, 'GET')).ok).toBe(false);
      expect(await history.events(mediaId)).toEqual([]);
    } finally {
      await database.command({ collMod: 'audit_outbox', validator: {} });
    }
  }, 20000);

  it('records only the first successful confirmation and delivers it after Kafka recovery', async () => {
    const upload = await request('uploads', 'POST', {
      mimeType: 'image/png',
      bytes: 512,
    });

    expect(upload.status).toBe(201);

    const {
      data: { mediaId },
    } = (await upload.json()) as { data: { mediaId: string } };
    const confirm = () => request('uploads/' + mediaId + '/confirm', 'POST');
    const pending = () =>
      connection
        .getClient()
        .db(dbName)
        .collection<AuditOutbox>('audit_outbox')
        .find()
        .toArray();

    expect(await pending()).toEqual([]);

    provider.getImage.mockResolvedValueOnce({ format: 'jpg', bytes: 512 });

    expect((await confirm()).ok).toBe(false);
    expect(await pending()).toEqual([]);

    const results = await Promise.all([confirm(), confirm()]);
    const processIds = await Promise.all(
      results.map(async (response) => {
        expect(response.status).toBe(200);

        return ((await response.json()) as { processId: string }).processId;
      }),
    );

    expect((await confirm()).status).toBe(200);
    expect((await request(mediaId, 'GET')).status).toBe(200);

    const entries = await pending();

    expect(entries).toHaveLength(1);

    const event = entries[0].event;

    expect(processIds).toContain(event.processId);
    expect(JSON.stringify(entries)).not.toContain('private-');
    expect(await history.events(mediaId)).toEqual([]);

    await stop();
    await start(true);
    await waitForKafka(async () => !(await pending()).length, 20000);

    const events = await history.events(mediaId);

    expect(events).toMatchObject([
      {
        eventId: event.eventId,
        processId: event.processId,
        action: 'image.confirm',
        actor: { type: 'staff', userId: actorUserId },
        target: { type: 'image', id: mediaId },
        changes: {
          details: {
            fields: [{ name: 'status', before: 'pending', after: 'ready' }],
          },
        },
      },
    ]);
    expect(JSON.stringify(events)).not.toContain('private-');
  }, 40000);
});

import { randomUUID } from 'node:crypto';
import { createServer, type AddressInfo } from 'node:net';

import {
  type INestApplication,
  type INestMicroservice,
  Module,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ClientGrpcProxy, type GrpcOptions } from '@nestjs/microservices';
import { getConnectionToken, MongooseModule } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import type { RequestHandler } from 'express';
import type { Connection, mongo as mongodb } from 'mongoose';

import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import { MetadataKeys } from '@common/constants/common.constants';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { PermissionGuard } from '@common/guards/permissions.guard';
import { GrpcLoggingInterceptor } from '@common/interceptors/grpc-logging.interceptor';
import type {
  ContentDetail,
  ContentSummary,
} from '@common/interfaces/website-content/website-content';
import { fingerprintCreateInput } from '@common/utils/create-idempotency.util';
import { WebsiteContentController } from '@bff/website-content/controllers/website-content.controller';
import { UserModule } from '@identity/user/user.module';
import { ManagedAccountService } from '@identity/user/services/managed-account.service';
import { WebsiteContentModule } from '@identity/website-content/website-content.module';

const databaseUrl = process.env['IDENTITY_TEST_DATABASE_URL'];
const describeMongo = databaseUrl ? describe : describe.skip;

type CreateClaimFixture = {
  _id: string;
  fingerprint: string;
  token: string;
  leaseUntil: Date;
  expiresAt: Date;
};

@Module({
  providers: [
    {
      provide: ManagedAccountService,
      useValue: { listActiveStaff: async () => [] },
    },
  ],
  exports: [ManagedAccountService],
})
class EmptyAccountsModule {}

function freePort(): Promise<number> {
  const server = createServer();

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;

      server.close((error) => (error ? reject(error) : resolve(port)));
    });
  });
}

describeMongo('website page creation over HTTP and Identity gRPC', () => {
  const dbName = `website_test_${randomUUID().replaceAll('-', '')}`;
  let identity: INestMicroservice;
  let bff: INestApplication;
  let identityClient: ClientGrpcProxy;
  let mongo: Connection;
  let database: mongodb.Db;
  let claims: mongodb.Collection<CreateClaimFixture>;
  let base: string;

  beforeAll(async () => {
    const options = grpcOptions(GRPC_SERVICES.IDENTITY_SERVICE, {
      host: '127.0.0.1',
      port: await freePort(),
    });
    const rpcModule = await Test.createTestingModule({
      imports: [
        MongooseModule.forRoot(databaseUrl ?? '', { dbName }),
        WebsiteContentModule,
      ],
    })
      .overrideModule(UserModule)
      .useModule(EmptyAccountsModule)
      .compile();

    mongo = rpcModule.get<Connection>(getConnectionToken());

    if (!mongo.db) {
      throw new Error('Test database did not connect');
    }

    database = mongo.db;
    claims = database.collection<CreateClaimFixture>('website_content_creates');
    identity = rpcModule.createNestMicroservice<GrpcOptions>({
      ...options,
      logger: false,
    });
    identity.useGlobalInterceptors(new GrpcLoggingInterceptor());
    await identity.listen();

    identityClient = new ClientGrpcProxy(options.options);
    const httpModule = await Test.createTestingModule({
      controllers: [WebsiteContentController],
      providers: [
        { provide: GRPC_SERVICES.IDENTITY_SERVICE, useValue: identityClient },
      ],
    }).compile();

    bff = httpModule.createNestApplication({ logger: false });
    const authenticate: RequestHandler = (request, response, next) => {
      Reflect.set(request, MetadataKeys.USER_DATA, {
        userId: request.get('x-test-actor') ?? 'editor-a',
        permissions: [
          PERMISSION.UI_DASHBOARD_CONTENT,
          PERMISSION.WEBSITE_CONTENT_READ,
          PERMISSION.WEBSITE_CONTENT_UPDATE,
          ...(request.get('x-test-read-only')
            ? []
            : [PERMISSION.WEBSITE_CONTENT_CREATE]),
        ],
      });

      if (request.get('x-test-drop-response')) {
        response.end = (() => response.destroy()) as typeof response.end;
      }

      next();
    };
    bff.use(authenticate);
    bff.useGlobalGuards(new PermissionGuard(bff.get(Reflector)));
    bff.useGlobalPipes(new ValidationPipe({ transform: true }));
    await bff.listen(0, '127.0.0.1');
    base = `${await bff.getUrl()}/website-content`;
  });

  afterAll(async () => {
    await bff?.close();
    identityClient?.close();
    await mongo?.dropDatabase();
    await identity?.close();
  });

  function create(
    key: string,
    title: string,
    headers: Record<string, string> = {},
  ) {
    return fetch(base, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': key,
        ...headers,
      },
      body: JSON.stringify({ title }),
    });
  }

  async function list(search: string) {
    const response = await fetch(
      `${base}?${new URLSearchParams({ locale: 'vi', search })}`,
    );

    expect(response.status).toBe(200);

    return response.json() as Promise<{
      total: number;
      items: ContentSummary[];
    }>;
  }

  it('filters by both languages before paginating with Vietnamese title fallback', async () => {
    const prefix = randomUUID();
    const owner = randomUUID();
    const collection = database.collection<{ _id: string }>('website_content');
    const rows = ['Đà Lạt', 'An Giang', 'Bắc Ninh'].map((title, index) => ({
      _id: prefix + index,
      key: prefix + index,
      kind: 'page',
      path: '',
      archived: false,
      ownerId: owner,
      updatedAt: new Date(),
      translations: {
        vi: {
          version: 1,
          publishedVersion: index === 1 ? 1 : null,
          draft: { title, slug: prefix + index },
        },
      },
    }));

    await collection.insertMany(rows);

    try {
      const response = await fetch(
        base +
          '?' +
          new URLSearchParams({
            locale: 'en',
            ownerId: owner,
            viStatus: 'draft',
            enStatus: 'missing',
            limit: '1',
            page: '2',
          }),
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        total: 2,
        items: [{ title: 'Đà Lạt', id: prefix + '0' }],
      });
    } finally {
      await collection.deleteMany({ _id: { $in: rows.map((row) => row._id) } });
    }
  });

  it('returns the original page after response loss and preserves later edits', async () => {
    const key = randomUUID();
    const title = 'Journal after response loss';

    await expect(
      create(key, title, { 'x-test-drop-response': 'true' }),
    ).rejects.toThrow();

    const original = await list(title);
    const replay = await create(key, title);

    expect(replay.status).toBe(201);
    expect(original).toMatchObject({ total: 1 });
    const result = (await replay.json()) as ContentDetail;
    const id = original.items[0].id;
    expect(result.summary.id).toBe(id);

    const changed = { ...result.page, title: 'Edited journal draft' };
    const write = await fetch(`${base}/${id}/drafts/vi`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: result.version, page: changed }),
    });

    expect(write.status).toBe(200);
    expect(await (await create(key, title)).json()).toEqual(result);
    expect(await (await fetch(`${base}/${id}?locale=vi`)).json()).toMatchObject(
      {
        version: 2,
        page: changed,
      },
    );
  });

  it('conflicts on changed content and scopes a result to the authorized editor', async () => {
    const key = randomUUID();
    const title = 'Journal with separate editors';
    const initial = (await (await create(key, title)).json()) as ContentDetail;
    const conflict = await create(key, 'Different title');

    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toMatchObject({
      message: 'IDEMPOTENCY_CONFLICT',
    });
    expect(
      (await create(key, title, { 'x-test-read-only': 'true' })).status,
    ).toBe(403);

    const other = await create(key, title, { 'x-test-actor': 'editor-b' });

    expect(other.status).toBe(201);
    expect(((await other.json()) as ContentDetail).summary.id).not.toBe(
      initial.summary.id,
    );
    expect(await list(title)).toMatchObject({ total: 2 });
  });

  it('creates one page when the same editor submits one key concurrently', async () => {
    const key = randomUUID();
    const title = 'Journal submitted concurrently';
    const attempts = await Promise.all(
      Array.from({ length: 8 }, () => create(key, title)),
    );
    const original = await create(key, title);
    const result = (await original.json()) as ContentDetail;

    expect(original.status).toBe(201);

    for (const response of attempts) {
      if (response.status === 409) {
        expect(await response.json()).toMatchObject({
          message: 'IDEMPOTENCY_IN_PROGRESS',
        });
      } else {
        expect(response.status).toBe(201);
        expect(await response.json()).toEqual(result);
      }
    }

    expect(await list(title)).toMatchObject({
      total: 1,
      items: [result.summary],
    });
  });

  it('keeps a pending key bound to its input when the processing lease expires', async () => {
    const key = randomUUID();
    const title = 'Journal interrupted before commit';
    const scope = fingerprintCreateInput({
      operation: 'website-content.create',
      actorUserId: 'editor-a',
      key,
    });
    const now = Date.now();
    await claims.insertOne({
      _id: scope,
      fingerprint: fingerprintCreateInput({ title }),
      token: randomUUID(),
      expiresAt: new Date(now + 86_400_000),
      leaseUntil: new Date(now + 60_000),
    });

    const pending = await create(key, title);

    expect(pending.status).toBe(409);
    expect(await pending.json()).toMatchObject({
      message: 'IDEMPOTENCY_IN_PROGRESS',
    });

    await claims.updateOne(
      { _id: scope },
      { $set: { leaseUntil: new Date(now - 1000) } },
    );
    const conflict = await create(key, 'Different title');

    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toMatchObject({
      message: 'IDEMPOTENCY_CONFLICT',
    });
    expect((await create(key, title)).status).toBe(201);
    expect(await list(title)).toMatchObject({ total: 1 });
  });

  it('rolls back the page when MongoDB rejects recording the successful response', async () => {
    const key = randomUUID();
    const title = 'Journal that rolls back';

    await database.command({
      collMod: 'website_content_creates',
      validator: { response: { $exists: false } },
    });

    try {
      expect((await create(key, title)).status).toBe(500);
      expect(await list(title)).toMatchObject({ total: 0 });
    } finally {
      await database.command({
        collMod: 'website_content_creates',
        validator: {},
      });
    }

    expect((await create(key, title)).status).toBe(201);
    expect(await list(title)).toMatchObject({ total: 1 });
  });

  it('allows a distinct key or an expired key to create a page with the same title', async () => {
    const key = randomUUID();
    const title = 'Journal with repeated titles';
    const initial = (await (await create(key, title)).json()) as ContentDetail;

    await claims.updateOne(
      {
        _id: fingerprintCreateInput({
          operation: 'website-content.create',
          actorUserId: 'editor-a',
          key,
        }),
      },
      { $set: { expiresAt: new Date(Date.now() - 1000) } },
    );

    const expired = (await (await create(key, title)).json()) as ContentDetail;
    const separate = (await (
      await create(randomUUID(), title)
    ).json()) as ContentDetail;

    expect(
      new Set([initial, expired, separate].map(({ summary }) => summary.id))
        .size,
    ).toBe(3);
    expect(await list(title)).toMatchObject({ total: 3 });
  });
});

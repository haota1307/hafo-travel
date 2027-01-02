import { KafkaService, knowledgeChanged } from '@common/kafka';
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
import { of } from 'rxjs';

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
import { PublicWebsiteContentController } from '@bff/website-content/controllers/public-website-content.controller';
import { UserModule } from '@identity/user/user.module';
import { ManagedAccountService } from '@identity/user/services/managed-account.service';
import { WebsiteContentModule } from '@identity/website-content/website-content.module';

import { AuditModule } from '@audit/audit.module';
import { AuditController } from '@bff/audit/controllers/audit.controller';
import {
  auditKafka,
  auditKafkaModule,
  createAuditTopics,
} from '@bff/test/audit-kafka-fixture';
import type { ListAuditEventsResponse } from '@common/interfaces/grpc/audit/v1/audit';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';

jest.mock(
  '@common/audit-delivery/topics',
  () => jest.requireActual('@bff/test/audit-kafka-fixture').topics,
);

const withAudit = Boolean(process.env['OUTBOX_TEST_MONGODB_URL']);
const databaseUrl =
  process.env['IDENTITY_TEST_DATABASE_URL'] ??
  process.env['OUTBOX_TEST_MONGODB_URL'];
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
      useValue: {
        listActiveStaff: async () => [{ userId: 'editor-b', name: 'Owner' }],
      },
    },
  ],
  exports: [ManagedAccountService],
})
class StaffAccountsModule {}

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
  let audit: INestMicroservice;
  let auditClient: ClientGrpcProxy;
  let auditMongo: Connection;
  let identity: INestMicroservice;
  let bff: INestApplication;
  let identityClient: ClientGrpcProxy;
  let mongo: Connection;
  let database: mongodb.Db;
  let claims: mongodb.Collection<CreateClaimFixture>;
  let base: string;
  const published: object[] = [];

  beforeAll(async () => {
    if (withAudit) {
      await createAuditTopics();
      const auditOptions = grpcOptions(GRPC_SERVICES.AUDIT_SERVICE, {
        host: '127.0.0.1',
        port: await freePort(),
      });
      const history = await Test.createTestingModule({
        imports: [
          auditKafkaModule('audit'),
          MongooseModule.forRoot(databaseUrl ?? '', {
            dbName: dbName + '_history',
          }),
          AuditModule,
        ],
      }).compile();

      auditMongo = history.get<Connection>(getConnectionToken());
      audit = history.createNestMicroservice<GrpcOptions>({
        ...auditOptions,
        logger: false,
      });
      audit.useGlobalInterceptors(new GrpcLoggingInterceptor());
      await audit.listen();
      auditClient = new ClientGrpcProxy(auditOptions.options);
    }

    const options = grpcOptions(GRPC_SERVICES.IDENTITY_SERVICE, {
      host: '127.0.0.1',
      port: await freePort(),
    });
    const rpcModule = await Test.createTestingModule({
      imports: [
        MongooseModule.forRoot(databaseUrl ?? '', { dbName }),
        auditKafkaModule('identity', withAudit),
        WebsiteContentModule,
      ],
    })
      .overrideModule(UserModule)
      .useModule(StaffAccountsModule)
      .compile();

    const kafka = rpcModule.get(KafkaService);
    const publish = kafka.publish.bind(kafka);
    kafka.publish = async (topic, payload, options) => {
      if (topic === knowledgeChanged) {
        published.push(payload);

        return;
      }

      await publish(topic, payload, options);
    };
    mongo = rpcModule.get<Connection>(getConnectionToken());

    if (!mongo.db) {
      throw new Error('Test database did not connect');
    }

    database = mongo.db;
    await database.collection('users').insertOne({ userId: 'editor-a' });
    claims = database.collection<CreateClaimFixture>('website_content_creates');
    identity = rpcModule.createNestMicroservice<GrpcOptions>({
      ...options,
      logger: false,
    });
    identity.useGlobalInterceptors(new GrpcLoggingInterceptor());
    await identity.listen();

    identityClient = new ClientGrpcProxy(options.options);
    const httpModule = await Test.createTestingModule({
      controllers: [
        WebsiteContentController,
        PublicWebsiteContentController,
        ...(withAudit ? [AuditController] : []),
      ],
      providers: [
        ...(withAudit
          ? [{ provide: GRPC_SERVICES.AUDIT_SERVICE, useValue: auditClient }]
          : []),
        { provide: GRPC_SERVICES.IDENTITY_SERVICE, useValue: identityClient },
        {
          provide: GRPC_SERVICES.BOOKING_SERVICE,
          useValue: {
            getService: () => ({
              listPublicTours: ({ locale }: { locale: string }) =>
                of({
                  items:
                    locale === 'vi'
                      ? [
                          { slug: 'hue' },
                          { slug: 'da-lat' },
                          { slug: 'ha-noi' },
                          { slug: 'hoi-an' },
                          { slug: 'ha-long' },
                          { slug: 'phu-quoc' },
                        ]
                      : [],
                }),
            }),
          },
        },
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
          ...(request.get('x-test-no-publish')
            ? []
            : [PERMISSION.WEBSITE_CONTENT_PUBLISH]),
          PERMISSION.WEBSITE_CONTENT_ARCHIVE,
          PERMISSION.AUDIT_GET_ALL,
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
  }, 30000);

  afterAll(async () => {
    await bff?.close();
    identityClient?.close();
    await mongo?.dropDatabase();
    await identity?.close();
    auditClient?.close();
    await auditMongo?.dropDatabase();
    await audit?.close();
    await auditKafka.close();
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

  it('publishes up to six distinct public journeys in the homepage language and keeps drafts private', async () => {
    const initial = (await (
      await fetch(base + '/home?locale=vi')
    ).json()) as ContentDetail;
    const read = async (locale: string) => {
      const response = await fetch(
        `${await bff.getUrl()}/public/website-content/pages/home?locale=${locale}&kind=builtin`,
      );
      expect(response.status).toBe(200);
      const { page } = (await response.json()) as ContentDetail;

      return page?.blocks.find(({ type }) => type === 'featured-retreats')
        ?.items;
    };
    const write = (
      slugs: string[],
      publish = false,
      version = initial.version,
      deny = false,
    ) =>
      fetch(`${base}/home/${publish ? 'publish' : 'drafts'}/vi`, {
        method: publish ? 'POST' : 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(deny && { 'x-test-no-publish': '1' }),
        },
        body: JSON.stringify({
          version,
          page: {
            ...initial.page,
            blocks: initial.page?.blocks.map((block) =>
              block.type === 'featured-retreats'
                ? { ...block, items: slugs.map((slug) => ({ slug })) }
                : block,
            ),
          },
        }),
      });
    const selected = [
      'ha-noi',
      'hue',
      'da-lat',
      'hoi-an',
      'ha-long',
      'phu-quoc',
    ];

    expect((await write([...selected, 'sa-pa'])).status).toBe(400);
    expect((await write(['hue', 'hue'])).status).toBe(400);
    expect((await write(['sa-pa'], true)).status).toBe(400);
    expect((await write(selected, true, initial.version, true)).status).toBe(
      403,
    );

    const draft = await write(selected);
    expect(draft.status).toBe(200);
    expect(await read('vi')).toEqual([]);
    const { version } = (await draft.json()) as ContentDetail;

    expect((await write(selected, true, version)).status).toBe(201);
    expect(await read('vi')).toEqual(selected.map((slug) => ({ slug })));
    expect(await read('en')).toEqual([]);
  });

  it('reserves published paths per language and redirects earlier slugs to the latest publication', async () => {
    const initial = (await (
      await create(randomUUID(), 'Đà Nẵng 2026!')
    ).json()) as ContentDetail;
    const other = (await (
      await create(randomUUID(), 'Other city')
    ).json()) as ContentDetail;
    const id = initial.summary.id;
    const publish = (
      pageId: string,
      locale: string,
      version: number,
      slug: string,
    ) =>
      fetch(`${base}/${pageId}/publish/${locale}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version, page: { ...initial.page, slug } }),
      });
    const publicBase = `${await bff.getUrl()}/public/website-content`;
    const read = (locale: string) =>
      fetch(`${publicBase}/pages/da-nang-2026?locale=${locale}&kind=page`);

    expect(initial.page?.slug).toBe('da-nang-2026');
    expect((await read('vi')).status).toBe(404);
    expect((await publish(id, 'vi', 1, 'da--nang')).status).toBe(400);
    expect((await publish(id, 'vi', 1, 'da-nang-2026')).status).toBe(201);
    expect((await read('en')).status).toBe(404);
    expect((await publish(id, 'en', 0, 'da-nang-2026')).status).toBe(201);
    expect((await publish(id, 'vi', 2, 'da-nang')).status).toBe(201);
    expect(
      (await publish(other.summary.id, 'vi', 1, 'da-nang-2026')).status,
    ).toBe(409);
    expect(await (await read('vi')).json()).toMatchObject({
      id,
      redirect: true,
      path: '/pages/da-nang',
      localizedPaths: { vi: '/pages/da-nang', en: '/pages/da-nang-2026' },
    });
    expect(await (await read('en')).json()).toMatchObject({
      id,
      redirect: false,
      path: '/pages/da-nang-2026',
    });
    expect(
      await (await fetch(`${publicBase}/links?locale=vi`)).json(),
    ).toMatchObject({
      [id]: '/pages/da-nang',
    });
    expect(await list('Đà Nẵng 2026')).toMatchObject({
      items: [{ id, path: '/pages/da-nang' }],
    });
  });

  (withAudit ? it : it.skip)(
    'audits each page change once across languages without disclosing drafts',
    async () => {
      published.length = 0;
      const from = new Date().toISOString();
      const key = randomUUID();
      const title = 'Private draft';
      const initial = (await (
        await create(key, title)
      ).json()) as ContentDetail;
      const id = initial.summary.id;

      expect(await (await create(key, title)).json()).toEqual(initial);

      const write = async (path: string, body: object, status = 200) => {
        const response = await fetch(base + '/' + id + '/' + path, {
          method:
            path.startsWith('publish') || path.startsWith('unpublish')
              ? 'POST'
              : 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });

        expect(response.status).toBe(status);

        return response.json();
      };

      const page = { ...initial.page, description: 'Secret paragraph' };
      const edited = { ...page, description: 'Secret paragraph edited' };

      await write('owner', { ownerId: 'editor-b' });
      await write('owner', { ownerId: 'editor-b' });
      await write('drafts/vi', { version: 1, page });
      await write('drafts/vi', { version: 1, page: edited }, 409);
      await write('drafts/vi', { version: 2, page: edited });
      expect(
        await write('drafts/vi', { version: 3, page: edited }),
      ).toMatchObject({ version: 3 });
      await write('publish/vi', { version: 3, page: edited }, 201);
      await write('publish/en', { version: 0, page }, 201);
      await write('unpublish/en', {}, 201);
      await write('publish/en', { version: 1, page }, 201);
      await write('archive', { archived: true });
      await write('archive', { archived: false });
      await waitForKafka(
        () =>
          published.filter((event) => 'key' in event && event.key === id)
            .length === 6,
      );

      expect(published).toEqual(
        expect.arrayContaining([
          { kind: 'page', key: id, locale: 'vi', removed: false, version: 4 },
          { kind: 'page', key: id, locale: 'en', removed: true, version: 6 },
          { kind: 'page', key: id, locale: 'vi', removed: true, version: 8 },
        ]),
      );

      const history = async (excludeDrafts = false, locale = 'vi') => {
        const filters = new URLSearchParams({
          page: '1',
          modules: 'content',
          search: id,
          from,
          locale,
          excludeDrafts: String(excludeDrafts),
        });
        const response = await fetch(
          `${await bff.getUrl()}/audit/events?${filters}`,
        );

        expect(response.status).toBe(200);

        return response.json() as Promise<ListAuditEventsResponse>;
      };

      await waitForKafka(async () => (await history()).total === 10);
      const result = await history();

      for (const event of result.events) {
        expect(event).toMatchObject({
          actor: { type: 'staff', userId: 'editor-a' },
          target: { type: 'page', id },
        });
      }

      expect(result.events.map((event) => event.action).sort()).toEqual([
        'page.archive',
        'page.create',
        'page.draft',
        'page.draft',
        'page.owner',
        'page.publish',
        'page.publish',
        'page.publish',
        'page.restore',
        'page.unpublish',
      ]);
      const fields = (action: string) =>
        result.events
          .filter((event) => event.action === action)
          .map((event) => event.changes?.details?.fields);

      expect(fields('page.draft')).toEqual(
        expect.arrayContaining(
          ['2', '3'].map((after) => [
            { name: 'locale', after: 'vi' },
            { name: 'version', after },
          ]),
        ),
      );
      expect(fields('page.unpublish')).toEqual([
        [{ name: 'locale', after: 'en' }],
      ]);
      expect(fields('page.owner')).toEqual([
        [{ name: 'ownerId', after: 'editor-b' }],
      ]);
      expect(JSON.stringify(result.events)).not.toContain('Secret paragraph');

      for (const locale of ['vi', 'en']) {
        const filtered = await history(true, locale);

        expect(filtered.total).toBe(8);
        expect(
          filtered.events.some((event) => event.action === 'page.draft'),
        ).toBe(false);
        expect(filtered.actionCounts).toContainEqual({
          action: 'page.publish',
          count: 3,
        });
      }

      expect(JSON.stringify(result.events)).not.toContain(title);
    },
    30000,
  );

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

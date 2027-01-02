import { countTokens } from 'gpt-tokenizer/encoding/o200k_base';
import { randomUUID } from 'node:crypto';
import type {
  Request,
  Response as ExpressResponse,
  NextFunction,
} from 'express';
import {
  Global,
  Module,
  type INestApplication,
  type INestMicroservice,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClientGrpcProxy, type GrpcOptions } from '@nestjs/microservices';
import { Test } from '@nestjs/testing';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { of } from 'rxjs';
import { DataSource } from 'typeorm';

import { MetadataKeys } from '@common/constants/common.constants';
import { PermissionGuard } from '@common/guards/permissions.guard';
import type {
  AssistantReply,
  AssistantResponse,
  Conversation,
  ConversationList,
  KnowledgeDetail,
  KnowledgeItem,
  KnowledgeList,
  KnowledgeResults,
} from '@common/interfaces/grpc/ai-agent/v1/ai-agent';
import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import {
  CATALOG_SERVICE_NAME,
  type CatalogServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import { CartController } from '@booking/catalog/controllers/cart.controller';
import { CatalogController } from '@booking/catalog/controllers/catalog.controller';
import { CartRepository } from '@booking/catalog/repositories/cart.repository';
import { CatalogRepository } from '@booking/catalog/repositories/catalog.repository';
import { CartService } from '@booking/catalog/services/cart.service';
import { CatalogService } from '@booking/catalog/services/catalog.service';
import { CartController as CustomerCartController } from '@bff/booking/controllers/cart.controller';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';
import { GrpcLoggingInterceptor } from '@common/interceptors/grpc-logging.interceptor';
import { KnowledgeConsumer } from '@ai-agent/tools/knowledge.consumer';
import {
  KafkaService,
  indexKnowledge,
  knowledgeChanged,
  knowledgeIndexGroup,
} from '@common/kafka';
import { KafkaFixture, waitForKafka } from '@common/kafka-test/kafka-fixture';

jest.mock('@common/kafka', () =>
  jest
    .requireActual('@bff/test/fixtures/workflow-topics.fixture')
    .workflowTopics(),
);

import { defaultAssistantLimits } from '@common/constants/assistant-limits';
import { RedisProvider } from '@common/configuration/redis.config';
import { ChatAccess } from '@bff/assistant/services/chat-access.service';
import { Redis } from 'ioredis';
import { KnowledgeService } from '@ai-agent/tools/services/knowledge.service';
import { AgentModule } from '@ai-agent/agent/agent.module';
import { registerKnowledgeBodyParser } from '@bff/assistant/middlewares/knowledge-body-parser.middleware';
import { KnowledgeController } from '@bff/assistant/controllers/knowledge.controller';
import { freePort } from '@bff/test/fixtures/network.fixture';

type ChatResponse = AssistantResponse & { reply: AssistantReply };

const url = process.env['AI_AGENT_TEST_DATABASE_URL'];
const suite = url ? describe : describe.skip;

function loadAssistantConfiguration(values: NodeJS.ProcessEnv) {
  const env = jest.replaceProperty(process, 'env', {
    NODE_ENV: 'test',
    GLOBAL_PREFIX: 'api',
    ...values,
  });

  try {
    const agent =
      jest.requireActual<typeof import('@ai-agent/config')>('@ai-agent/config');

    return {
      agentConfig: { ...agent.CONFIGURATION.AGENT_CONFIG },
    };
  } finally {
    env.restore();
  }
}

describe('Assistant configuration at startup', () => {
  it.each([
    ['0', 0],
    ['', 86_400],
    ['900', 900],
  ] as const)(
    'reads AI_AGENT_SYNC_SECONDS="%s" as %i seconds',
    (value, expected) => {
      jest.isolateModules(() => {
        const { agentConfig } = loadAssistantConfiguration({
          AI_AGENT_SYNC_SECONDS: value,
        });

        expect(agentConfig.SYNC_SECONDS).toBe(expected);
      });
    },
  );

  it.each([
    ['AI_AGENT_TURN_TIMEOUT_MS', '0'],
    ['AI_AGENT_OPENAI_TIMEOUT_MS', '0'],
    ['AI_AGENT_SYNC_SECONDS', '86401'],
    ['AI_AGENT_MAX_TOOL_CALLS', '11'],
    ['AI_AGENT_MAX_TOKENS', '0'],
    ['AI_AGENT_MAX_OUTPUT_TOKENS', '15'],
  ])('rejects %s=%s before accepting requests', (name, value) => {
    jest.isolateModules(() => {
      expect(() => loadAssistantConfiguration({ [name]: value })).toThrow(
        'Configuration is invalid',
      );
    });
  });
});

suite('Assistant via HTTP and gRPC', () => {
  const schema = 'assistant_test_' + randomUUID().replaceAll('-', '');
  const root = new DataSource({ type: 'postgres', url });
  const db = new DataSource({
    type: 'postgres',
    url,
    extra: { options: '-c search_path=' + schema + ',public' },
    schema,
    migrations: require('@ai-agent/migrations/index.cjs'),
  });
  const { agentConfig } = loadAssistantConfiguration({
    OPENAI_API_KEY: 'test',
    AI_AGENT_SYNC_SECONDS: '0',
  });
  const { AssistantController } = jest.requireActual<
    typeof import('@bff/assistant/controllers/assistant.controller')
  >('@bff/assistant/controllers/assistant.controller');

  @Global()
  @Module({
    providers: [
      { provide: DataSource, useValue: db },
      {
        provide: ConfigService,
        useValue: new ConfigService({
          AGENT_CONFIG: agentConfig,
          REDIS_CONFIG: {
            HOST: '127.0.0.1',
            PORT: Number(process.env['AI_AGENT_TEST_REDIS_PORT'] || 1),
          },
        }),
      },
    ],
    exports: [DataSource, ConfigService],
  })
  class TestInfrastructureModule {}
  const chatConfig = new ConfigService({ TURNSTILE_SECRET_KEY: 'test' });
  const limits = { ...defaultAssistantLimits };
  const website = {
    listPublicWebsiteLinks: jest.fn(() => of({ paths: {} })),
    getPublicWebsitePage: jest.fn(),
  };
  const catalog = {
    listPublicTours: jest.fn(),
    getTourProfiles: jest.fn(),
    getPublicTour: jest.fn(),
    quotePublicDeparture: jest.fn(),
    compareGroupTours: jest.fn(),
  };
  let redis: Redis;
  let knowledge: KnowledgeService;
  let app: INestApplication;
  let rpc: INestMicroservice;
  let address: string;
  let tracker = randomUUID();
  const send = (input: object, headers: Record<string, string> = {}) =>
    fetch(address + '/public/assistant/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(input),
    });

  beforeAll(async () => {
    redis = new Redis({
      host: '127.0.0.1',
      port: Number(process.env['AI_AGENT_TEST_REDIS_PORT'] || 6379),
      keyPrefix: schema + ':',
    });
    await root.initialize();
    await root.query('CREATE EXTENSION IF NOT EXISTS vector');
    await root.query('CREATE SCHEMA ' + schema);
    await db.initialize();
    await db.runMigrations();
    const options = grpcOptions(GRPC_SERVICES.AI_AGENT_SERVICE, {
      host: '127.0.0.1',
      port: await freePort(),
    });
    const module = await Test.createTestingModule({
      imports: [TestInfrastructureModule, AgentModule],
    })
      .overrideProvider(GRPC_SERVICES.IDENTITY_SERVICE)
      .useValue({ getService: () => website })
      .overrideProvider(GRPC_SERVICES.BOOKING_SERVICE)
      .useValue({ getService: () => catalog })
      .compile();
    knowledge = module.get(KnowledgeService);
    rpc = module.createNestMicroservice<GrpcOptions>(options);
    rpc.useGlobalInterceptors(new GrpcLoggingInterceptor());
    await rpc.listen();
    const client = new ClientGrpcProxy(options.options);
    const gateway = await Test.createTestingModule({
      imports: [
        ThrottlerModule.forRoot([
          { limit: 100, ttl: 60000, getTracker: () => tracker },
        ]),
      ],
      controllers: [AssistantController, KnowledgeController],
      providers: [
        {
          provide: ConfigService,
          useValue: chatConfig,
        },
        ChatAccess,
        {
          provide: GRPC_SERVICES.IDENTITY_SERVICE,
          useValue: {
            getService: () => ({
              getSiteSettings: () => of({ settings: { assistant: limits } }),
            }),
          },
        },
        { provide: RedisProvider, useValue: { createClient: () => redis } },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_GUARD, useClass: PermissionGuard },
        { provide: GRPC_SERVICES.AI_AGENT_SERVICE, useValue: client },
      ],
    }).compile();
    app = gateway.createNestApplication();
    registerKnowledgeBodyParser(app, '');
    app.use((req: Request, res: ExpressResponse, next: NextFunction) => {
      const userId = req.get('x-test-user');

      if (userId) {
        const permissions = req.get('x-test-permissions')?.split(',') ?? [];
        Object.assign(req, {
          [MetadataKeys.USER_DATA]: { userId, permissions },
        });
      }

      next();
    });
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.listen(0, '127.0.0.1');
    address = await app.getUrl();
  });

  afterAll(async () => {
    redis?.disconnect();
    await app?.close();
    await rpc?.close();

    if (db.isInitialized) {
      await db.destroy();
    }
    if (root.isInitialized) {
      await root.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE');
      await root.destroy();
    }
  });

  const outbound: {
    input: object[];
    model: string;
    tools?: { name: string; parameters: { properties: object } }[];
  }[] = [];
  const outputs: object[] = [];
  const answer = {
    type: 'message',
    content: [{ type: 'output_text', text: 'Bạn muốn đi đâu?' }],
  };
  const input = {
    locale: 'vi',
    message: 'Tư vấn cho 0912345678',
    history: [{ role: 'user', text: 'a@example.org' }],
  };
  const real = global.fetch;
  let providerStarted: (() => void) | undefined;
  let waitForCancellation: (() => void) | undefined;
  let onEmbedding: (() => Promise<Response | undefined>) | undefined;

  beforeEach(() => {
    chatConfig.set('TURNSTILE_SECRET_KEY', 'test');
    onEmbedding = undefined;
    providerStarted = undefined;
    waitForCancellation = undefined;
    redis.options.keyPrefix = schema + ':' + randomUUID() + ':';
    Object.assign(limits, defaultAssistantLimits, {
      guestPerMinute: 100,
      userPerMinute: 100,
      guestDailyLimit: 100,
      guestIpDailyLimit: 1000,
    });
    tracker = randomUUID();
    jest.clearAllMocks();
    outbound.length = 0;
    outputs.length = 0;
    jest
      .spyOn(global, 'fetch')
      .mockImplementation(async (endpoint, options) => {
        if (String(endpoint).startsWith(address)) {
          return real(endpoint, options);
        }

        if (String(endpoint).endsWith('/siteverify')) {
          return Response.json({
            success: String(options?.body).includes('response=valid'),
            action: 'chat',
          });
        }

        outbound.push(JSON.parse(String(options?.body)));

        if (String(endpoint).endsWith('/embeddings')) {
          const response = await onEmbedding?.();

          if (response) {
            return response;
          }

          const data = outbound[outbound.length - 1].input.map(
            (text, index) => ({
              index,
              embedding: [
                /biển|beach|cát/.test(String(text)) ? 1 : 0,
                1,
                ...Array(510).fill(0),
              ],
            }),
          );

          return Promise.resolve(
            Response.json({ data, usage: { prompt_tokens: 8 } }),
          );
        }

        if (waitForCancellation) {
          const signal = options?.signal;

          return new Promise<Response>((_, reject) => {
            signal?.addEventListener(
              'abort',
              () => {
                waitForCancellation?.();
                reject(signal.reason);
              },
              { once: true },
            );
            providerStarted?.();
          });
        }

        const item = outputs.shift();

        if (!item) {
          return Promise.resolve(Response.error());
        }

        const response = {
          output: [item],
          status: 'completed',
          usage: { input_tokens: 40, output_tokens: 10 },
        };

        if (JSON.parse(String(options?.body)).stream) {
          const events = [
            ...(item === answer
              ? ['Bạn ', '\uE200cite', '\uE202ref\uE201muốn đi đâu?'].map(
                  (delta) => ({ type: 'response.output_text.delta', delta }),
                )
              : []),
            { type: 'response.completed', response },
          ];

          return new Response(
            events
              .map((event) => 'data: ' + JSON.stringify(event) + '\r\n\r\n')
              .join(''),
            { headers: { 'content-type': 'text/event-stream' } },
          );
        }

        return Response.json(response);
      });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const reader = ['UI:dashboard/knowledge', 'knowledge.read'];
  const editor = [
    ...reader,
    'knowledge.create',
    'knowledge.update',
    'knowledge.delete',
  ];

  function manage(
    path = '',
    method = 'GET',
    body?: object,
    permissions = editor,
  ) {
    return fetch(address + '/knowledge' + path, {
      method,
      headers: {
        'x-test-user': 'editor',
        'x-test-permissions': permissions.join(','),
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    });
  }

  async function listKnowledge() {
    const response = await manage();
    expect(response.ok).toBe(true);

    return (await response.json()) as KnowledgeList;
  }

  async function findKnowledge(matches: (item: KnowledgeItem) => boolean) {
    const { items } = await listKnowledge();
    const item = items.find(matches);

    if (!item) {
      throw new Error('Expected a matching knowledge item');
    }

    return item;
  }

  async function readKnowledge(id: string) {
    const response = await manage('/' + id);
    expect(response.ok).toBe(true);
    const { item } = (await response.json()) as KnowledgeDetail;

    if (!item) {
      throw new Error('Expected knowledge details');
    }

    return item;
  }

  const guide = {
    title: 'Hành lý',
    locale: 'vi',
    content: 'Mang theo áo khoác khi đi biển.',
  };

  it('keeps new documents disabled and separates viewing, editing and deleting', async () => {
    expect((await fetch(address + '/knowledge')).status).toBe(401);
    expect(
      (await manage('', 'GET', undefined, ['knowledge.read'])).status,
    ).toBe(403);
    expect((await manage('', 'POST', guide, reader)).status).toBe(403);
    expect((await manage('', 'POST', { ...guide, enabled: true })).status).toBe(
      400,
    );
    expect((await manage('', 'POST', { ...guide, content: '  ' })).status).toBe(
      400,
    );
    expect((await manage('', 'POST', guide)).ok).toBe(true);
    const item = await findKnowledge((entry) => entry.title === guide.title);
    expect(item).toMatchObject({
      kind: 'manual',
      locale: 'vi',
      status: 'disabled',
      chunks: 0,
      path: '',
    });
    const path = '/' + item.id;
    expect(await (await manage(path)).json()).toMatchObject({
      item,
      content: guide.content,
    });
    expect((await manage(path, 'PUT', guide, reader)).status).toBe(403);
    expect((await manage(path, 'DELETE', undefined, reader)).status).toBe(403);
    expect((await manage(path, 'PUT', { ...guide, title: 'Lưu ý' })).ok).toBe(
      true,
    );
    expect(await (await manage(path)).json()).toMatchObject({
      item: { title: 'Lưu ý', status: 'disabled' },
    });
    expect((await manage(path, 'DELETE')).ok).toBe(true);
    expect((await manage(path)).status).toBe(404);
    expect(outbound).toHaveLength(0);
  });

  it('allows large Vietnamese document writes but keeps the default limit on chat', async () => {
    const large = { ...guide, content: 'đ'.repeat(58000) };
    expect((await manage('', 'POST', large)).ok).toBe(true);
    const { items } = await listKnowledge();
    const path = '/' + items[0].id;
    expect(
      (await manage(path, 'PUT', { ...large, title: 'Hướng dẫn' })).ok,
    ).toBe(true);
    expect(await (await manage(path)).json()).toMatchObject({
      content: large.content,
    });
    expect((await manage(path, 'DELETE')).ok).toBe(true);
    expect((await send({ ...input, message: large.content })).status).toBe(413);
  });

  it('uses only enabled, current, matching language material for preview and customer answers', async () => {
    const body = { ...guide, content: guide.content + ' Hotline 0912345678' };
    await manage('', 'POST', body);
    const guideItem = await findKnowledge((item) => item.title === guide.title);
    const path = '/' + guideItem.id;
    const enable = (enabled: boolean) =>
      manage(path + '/enabled', 'PUT', { enabled });
    const preview = async (locale = 'vi') =>
      (
        await manage('/preview', 'POST', { locale, query: 'đi biển' }, reader)
      ).json();

    expect(
      (await manage(path + '/enabled', 'PUT', { enabled: true }, reader))
        .status,
    ).toBe(403);
    expect(await preview()).toEqual({ items: [] });
    expect((await enable(true)).ok).toBe(true);
    expect(await preview('en')).toEqual({ items: [] });
    const result = (await preview()) as KnowledgeResults;
    expect(result.items).toEqual([
      expect.objectContaining({
        kind: 'manual',
        title: guide.title,
        path: '',
        excerpt: expect.stringContaining(guide.content),
        similarity: expect.closeTo(1),
      }),
    ]);
    expect(JSON.stringify(outbound)).not.toContain('0912345678');

    const lookup = tool('retrieve_knowledge', { query: 'đi biển', slug: null });
    outputs.push(lookup, answer);
    const response = (await (await send(input)).json()) as ChatResponse;
    expect(response.reply.sources).toEqual([]);
    expect(JSON.stringify(outbound.at(-1))).toContain(guide.content);

    if (process.env['AI_AGENT_TEST_REDIS_PORT']) {
      const count = outbound.length;
      outputs.push(lookup, answer);
      await send(input);
      expect(JSON.stringify(outbound.at(-1))).toContain(guide.content);
      expect(outbound).toHaveLength(count + 2);
    }

    expect((await enable(false)).ok).toBe(true);
    expect(await preview()).toEqual({ items: [] });
    outputs.push(lookup);
    expect(await (await send(input)).json()).toMatchObject({
      reply: { contact: true, sources: [] },
    });
    expect((await enable(true)).ok).toBe(true);
    expect(
      (await manage(path, 'PUT', { ...guide, content: 'Nội dung thay đổi' }))
        .ok,
    ).toBe(true);
    expect(await preview()).toEqual({ items: [] });
    expect((await enable(true)).ok).toBe(true);
    expect((await manage(path, 'DELETE')).ok).toBe(true);
    expect(await preview()).toEqual({ items: [] });
  });

  async function createBatch() {
    const other = {
      ...guide,
      title: 'Giờ đi',
      content: 'Khởi hành lúc 8 giờ.',
    };
    const drafts = [guide, other];

    for (const draft of drafts) {
      expect((await manage('', 'POST', draft)).ok).toBe(true);
    }

    const { items } = await listKnowledge();

    const selected = items.filter((item) =>
      drafts.some((draft) => item.title === draft.title),
    );
    expect(selected).toHaveLength(drafts.length);

    return selected.map(({ id, updatedAt }) => ({ id, updatedAt }));
  }

  it('enables a batch of selected drafts in one request and reuses their embeddings', async () => {
    const items = await createBatch();
    const enable = (permissions: string[]) =>
      manage('/bulk-enable', 'POST', { items }, permissions);

    expect((await enable(reader)).status).toBe(403);
    expect(outbound).toHaveLength(0);
    expect((await enable([...reader, 'knowledge.update'])).ok).toBe(true);
    expect(outbound).toHaveLength(1);
    expect(outbound[0].input).toHaveLength(2);

    for (const item of items) {
      const path = '/' + item.id;
      expect(await (await manage(path)).json()).toMatchObject({
        item: { status: 'ready', chunks: 1 },
      });
      await manage(path + '/enabled', 'PUT', { enabled: false });
      item.updatedAt = (await readKnowledge(item.id)).updatedAt;
    }

    expect((await enable(editor)).ok).toBe(true);
    expect(outbound).toHaveLength(1);

    for (const item of items) {
      await manage('/' + item.id, 'DELETE');
    }
  });

  it('disables selected documents together only for editors with current revisions', async () => {
    const items = await createBatch();
    const disable = (permissions = editor) =>
      manage('/bulk-disable', 'POST', { items }, permissions);

    expect((await manage('/bulk-enable', 'POST', { items })).ok).toBe(true);
    expect((await disable(reader)).status).toBe(403);

    items[0].updatedAt = (await readKnowledge(items[0].id)).updatedAt;
    expect((await disable()).status).toBe(409);
    expect((await readKnowledge(items[0].id)).status).toBe('ready');

    items[1].updatedAt = (await readKnowledge(items[1].id)).updatedAt;
    expect((await disable([...reader, 'knowledge.update'])).ok).toBe(true);
    expect(outbound).toHaveLength(1);

    for (const { id } of items) {
      expect(await readKnowledge(id)).toMatchObject({
        status: 'disabled',
        chunks: 1,
      });
      await manage('/' + id, 'DELETE');
    }
  });

  it('rejects invalid bulk selections before sending content to the provider', async () => {
    const updatedAt = new Date().toISOString();
    const item = { id: '1', updatedAt };
    const oversized = Array.from({ length: 51 }, (_, i) => ({
      id: String(i + 1),
      updatedAt,
    }));

    for (const items of [
      [],
      [item, item],
      [[item]],
      [{ id: '0', updatedAt }],
      oversized,
    ]) {
      expect((await manage('/bulk-enable', 'POST', { items })).status).toBe(
        400,
      );
    }

    expect(outbound).toHaveLength(0);
  });

  it('keeps the whole selection inactive on embedding failure or a concurrent edit', async () => {
    const items = await createBatch();
    const enable = () => manage('/bulk-enable', 'POST', { items });
    const checkInactive = async () => {
      for (const { id } of items) {
        expect(await (await manage('/' + id)).json()).toMatchObject({
          item: { status: 'disabled', chunks: 0 },
        });
      }
    };

    onEmbedding = async () => Response.error();
    expect((await enable()).status).toBe(503);
    await checkInactive();

    onEmbedding = async () => {
      await manage('/' + items[1].id, 'PUT', {
        ...guide,
        content: 'Nội dung mới',
      });

      return undefined;
    };
    expect((await enable()).status).toBe(409);
    await checkInactive();

    onEmbedding = undefined;
    expect((await enable()).status).toBe(409);
    expect(outbound).toHaveLength(2);

    for (const item of items) {
      await manage('/' + item.id, 'DELETE');
    }
  });

  it('keeps a draft unavailable on embedding failure and rejects an outdated activation', async () => {
    await manage('', 'POST', guide);
    const guideItem = await findKnowledge((item) => item.title === guide.title);
    const path = '/' + guideItem.id;
    const activate = () => manage(path + '/enabled', 'PUT', { enabled: true });
    const detail = async () => (await manage(path)).json();

    onEmbedding = async () => Response.error();
    expect((await activate()).status).toBe(503);
    expect(await detail()).toMatchObject({
      item: { status: 'failed', chunks: 0 },
      content: guide.content,
    });

    onEmbedding = async () => {
      await manage(path, 'PUT', { ...guide, content: 'Lưu ý mới' });

      return undefined;
    };
    expect((await activate()).status).toBe(409);
    expect(await detail()).toMatchObject({
      item: { status: 'disabled', chunks: 0 },
      content: 'Lưu ý mới',
    });

    onEmbedding = undefined;
    expect((await activate()).ok).toBe(true);
    expect(await detail()).toMatchObject({
      item: { status: 'ready', chunks: 1 },
    });
    expect((await manage(path, 'DELETE')).ok).toBe(true);
  });

  it('reindexes only enabled material when switching embedding models', async () => {
    catalog.listPublicTours.mockReturnValue(of({ items: [] }));
    await manage('', 'POST', guide);
    await manage('', 'POST', {
      ...guide,
      title: 'Draft',
      content: 'Do not embed this',
    });
    const guideItem = await findKnowledge((item) => item.title === guide.title);
    const path = '/' + guideItem.id;
    expect((await manage(path + '/enabled', 'PUT', { enabled: true })).ok).toBe(
      true,
    );
    const previous = agentConfig.EMBEDDING_MODEL;

    try {
      agentConfig.EMBEDDING_MODEL = 'updated-model';
      await knowledge.sync();
      await knowledge.sync();
      expect(
        outbound.filter((entry) => entry.model === 'updated-model'),
      ).toEqual([expect.objectContaining({ input: [guide.content] })]);
      expect(
        await (
          await manage('/preview', 'POST', { locale: 'vi', query: 'biển' })
        ).json(),
      ).toMatchObject({
        items: [{ title: guide.title }],
      });
    } finally {
      agentConfig.EMBEDDING_MODEL = previous;

      for (const item of (await listKnowledge()).items) {
        if (item.kind === 'manual') {
          await manage('/' + item.id, 'DELETE');
        }
      }
    }
  });

  it('answers a guest without leaking contacts or accepting a client account id', async () => {
    outputs.push(answer);
    expect((await send({ ...input, userId: 'another' })).status).toBe(400);
    expect(await (await send(input)).json()).toMatchObject({
      reply: { text: 'Bạn muốn đi đâu?' },
    });
    expect(outbound).toHaveLength(1);
    expect(JSON.stringify(outbound)).not.toMatch(/0912345678|example.org/);
  });

  it('masks contacts while preserving dates and booking references sent to the provider', async () => {
    outputs.push(answer);
    const message =
      'Email me at abc@example.org or +84 912 345 678 for BK-1234567890 on 2030-01-12';

    expect((await send({ locale: 'en', message })).ok).toBe(true);
    expect(outbound[0].input).toEqual([
      {
        role: 'user',
        content:
          'Email me at [email] or [phone] for BK-1234567890 on 2030-01-12',
      },
    ]);
  });

  it('offers contact on provider failure and stops before a request exceeding the budget', async () => {
    expect(await (await send({ ...input, locale: 'en' })).json()).toMatchObject(
      { reply: { contact: true, text: expect.stringContaining('retry') } },
    );
    const previous = agentConfig.MAX_TOKENS;
    agentConfig.MAX_TOKENS = 50;

    try {
      expect(await (await send(input)).json()).toMatchObject({
        reply: { contact: true, text: expect.stringContaining('giới hạn') },
      });
      expect(outbound).toHaveLength(1);
    } finally {
      agentConfig.MAX_TOKENS = previous;
    }
  });

  function tool(name: string, args: object) {
    return {
      type: 'function_call',
      call_id: 'test-' + outputs.length,
      name,
      arguments: JSON.stringify(args),
    };
  }

  const search = tool('search_tours', { q: 'Hạ Long', durationDays: 2 });
  const tours = [1, 2, 3, 4].map((index) => ({
    slug: 'trip-' + index,
    publicPath: '/retreats/trip-' + index,
    title: ['Hạ Long ' + index],
    fromPriceVnd: 1000000,
  }));
  it('streams actual tool progress and text before one complete verified response', async () => {
    catalog.listPublicTours.mockReturnValue(of({ items: tours }));
    outputs.push(search, answer);
    const result = await fetch(address + '/public/assistant/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'text/event-stream',
      },
      body: JSON.stringify(input),
    });
    expect(result.headers.get('content-type')).toContain('text/event-stream');
    const events = (await result.text())
      .trim()
      .split('\n\n')
      .map((line) => JSON.parse(line.slice(6)));
    expect(events.some((event) => event.stage === 'search_tours')).toBe(true);
    expect(events.map((event) => event.delta).join('')).toBe(
      'Bạn muốn đi đâu?',
    );
    expect(events.filter((event) => event.result)).toHaveLength(1);
    expect(events.at(-1).result.reply.tours).toHaveLength(3);
    expect(events.at(-1).result.reply.text).toBe('Bạn muốn đi đâu?');
  });

  it('ranks published activity matches before limiting cards and honors explicit price order', async () => {
    catalog.listPublicTours.mockReturnValue(of({ items: tours }));
    catalog.getTourProfiles.mockReturnValue(
      of({
        items: tours.map(({ slug }, index) => ({
          slug,
          highlights: [index === 3 ? 'Nghỉ dưỡng tại bãi biển' : 'Leo núi'],
        })),
      }),
    );
    const needs = {
      q: 'Hạ Long',
      preference: 'thích nghỉ dưỡng',
      interests: ['nghỉ dưỡng'],
      avoid: ['leo núi'],
    };
    outputs.push(
      tool('search_tours', needs),
      answer,
      tool('search_tours', { ...needs, sort: 'price-asc' }),
      answer,
    );
    const first = (await (await send(input)).json()) as ChatResponse;
    expect(first.reply.tours[0].slug).toBe('trip-4');
    expect(JSON.parse(first.summary ?? '{}').choices[0].slug).toBe('trip-4');
    expect(JSON.stringify(outbound[1].input)).toContain(
      'Nghỉ dưỡng tại bãi biển',
    );
    const next = (await (await send(input)).json()) as ChatResponse;
    expect(next.reply.tours[0].slug).toBe('trip-1');
  });

  it('validates and limits public searches, rejects unknown writes and stops loops', async () => {
    catalog.listPublicTours.mockReturnValue(of({ items: tours }));
    outputs.push(search, answer);
    const result = (await (await send(input)).json()) as ChatResponse;
    expect(catalog.listPublicTours.mock.calls[0][0]).toMatchObject({
      locale: 'vi',
      filters: { q: 'Hạ Long', durationDays: 2 },
    });
    expect(result.reply.tours).toHaveLength(3);
    expect(result.reply.tours[0].path).toBe('/retreats/trip-1');

    for (const call of [
      tool('search_tours', { durationDays: -1 }),
      tool('save_cart', {}),
    ]) {
      outputs.push(call);
      expect(await (await send(input)).json()).toMatchObject({
        reply: { tours: [], contact: true },
      });
    }

    expect(catalog.listPublicTours).toHaveBeenCalledTimes(1);
    outputs.push(...Array(10).fill(search));
    expect(await (await send(input)).json()).toMatchObject({
      reply: { contact: true },
    });
    expect(catalog.listPublicTours.mock.calls.length).toBeLessThanOrEqual(6);
  });

  const retrieve = tool('retrieve_knowledge', {
    query: 'bãi cát',
    slug: 'trip-1',
  });
  it('indexes only the current tour event and removes a withdrawn source immediately', async () => {
    const event = {
      kind: 'tour',
      key: 'event-tour',
      locale: 'vi',
      version: 1,
      removed: false,
    } as const;
    const page = {
      title: 'Public tour',
      about: ['Current details'],
      special: [],
      included: [],
      excluded: [],
      itinerary: [],
      schedule: [],
      scheduleDescription: [],
      team: [],
    };
    catalog.getPublicTour.mockImplementation(() =>
      of({ ...tours[0], slug: event.key, page }),
    );
    const consumer = new KnowledgeConsumer(db, knowledge, {
      sendCommand: async (topic: string, payload: typeof event) =>
        consumer.index(payload),
    } as unknown as KafkaService);
    await consumer.receive(event);
    await consumer.flush(new Date(Date.now() + 31000));
    expect((await listKnowledge()).items).toContainEqual(
      expect.objectContaining({ title: 'Public tour', status: 'ready' }),
    );
    await consumer.receive({ ...event, version: 2, removed: true });
    await consumer.receive(event);
    await consumer.index(event);
    expect(
      (await listKnowledge()).items.some(
        (item) => item.title === 'Public tour',
      ),
    ).toBe(false);
  });
  it('coalesces five revisions and fences late embeddings after removal', async () => {
    const now = Date.now();
    const clock = jest.spyOn(Date, 'now').mockReturnValue(now);
    const event = {
      kind: 'tour',
      key: 'delayed-tour',
      locale: 'vi',
      version: 1,
      removed: false,
    } as const;
    const page = {
      title: 'Delayed tour',
      about: ['Current details'],
      special: [],
      included: [],
      excluded: [],
      itinerary: [],
      schedule: [],
      scheduleDescription: [],
      team: [],
    };
    catalog.getPublicTour.mockImplementation(() =>
      of({ ...tours[0], slug: event.key, page }),
    );
    const dispatch = jest.fn(
      async (
        topic: string,
        payload: Parameters<KnowledgeConsumer['index']>[0],
      ) => consumer.index(payload),
    );
    const consumer: KnowledgeConsumer = new KnowledgeConsumer(db, knowledge, {
      sendCommand: dispatch,
    } as unknown as KafkaService);

    for (let version = 1; version <= 5; version++) {
      clock.mockReturnValue(now + version * 1000);
      await consumer.receive({ ...event, version });
    }

    await consumer.flush(new Date(now + 34999));
    expect(dispatch).not.toHaveBeenCalled();
    onEmbedding = async () => {
      await consumer.receive({ ...event, version: 6, removed: true });

      return undefined;
    };
    let resume!: () => void;
    let started!: () => void;
    const gate = new Promise<void>((resolve) => {
      resume = resolve;
    });
    const sent = new Promise<void>((resolve) => {
      started = resolve;
    });
    dispatch.mockImplementationOnce(async (topic, payload) => {
      started();
      await gate;
      await consumer.index(payload);
    });
    const first = consumer.flush(new Date(now + 35000));
    await sent;
    await consumer.flush(new Date(now + 35000));
    resume();
    await first;
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch.mock.calls[0][1].version).toBe(5);
    expect(
      (await listKnowledge()).items.some((item) => item.title === page.title),
    ).toBe(false);
    clock.mockRestore();
  });
  it('retries indexing through Kafka, dead-letters an outage and recovers through the authorized API', async () => {
    const broker = new KafkaFixture();
    const dlt = indexKnowledge + '.' + knowledgeIndexGroup + '.dlt';
    const topics = [
      indexKnowledge,
      knowledgeChanged,
      dlt,
      knowledgeChanged + '.' + broker.groupId() + '.dlt',
    ];

    try {
      await broker.admin.connect();
      await broker.admin.createTopics({
        topics: topics.map((topic) => ({
          topic,
          numPartitions: 1,
          replicationFactor: 1,
        })),
      });
      const agent = await broker.startApp(
        [
          {
            provide: KnowledgeConsumer,
            inject: [KafkaService],
            useFactory: (kafka: KafkaService) =>
              new KnowledgeConsumer(db, knowledge, kafka),
          },
        ],
        {
          clientId: 'ai-agent',
          groupId: broker.groupId(),
          startPosition: 'EARLIEST',
        },
      );
      const producer = await broker.startApp([], {
        clientId: 'booking',
        mode: 'PRODUCER',
      });
      const key = 'recovery-tour';
      const page = {
        title: 'Recovered tour',
        about: ['Public text'],
        special: [],
        included: [],
        excluded: [],
        itinerary: [],
        schedule: [],
        scheduleDescription: [],
        team: [],
      };
      catalog.getPublicTour.mockImplementation(() =>
        of({ ...tours[0], slug: key, page }),
      );
      onEmbedding = async () => Response.error();
      await producer
        .get(KafkaService)
        .publish(
          knowledgeChanged,
          { kind: 'tour', key, locale: 'vi', version: 1, removed: false },
          { key },
        );
      await waitForKafka(async () =>
        (await listKnowledge()).items.some((item) => item.title === key),
      );
      await agent.get(KnowledgeConsumer).flush(new Date(Date.now() + 31000));
      await waitForKafka(
        async () =>
          Number((await broker.admin.fetchTopicOffsets(dlt))[0].high) > 0,
        25000,
      );
      const source = await findKnowledge((item) => item.title === key);
      expect(source.status).toBe('failed');
      expect(outbound).toHaveLength(4);
      onEmbedding = undefined;
      const path = '/' + source.id + '/sync';
      expect((await manage(path, 'POST', undefined, reader)).status).toBe(403);
      expect((await manage(path, 'POST')).ok).toBe(true);
      expect((await readKnowledge(source.id)).status).toBe('ready');
    } finally {
      await broker.admin.deleteTopics({ topics });
      await broker.close();
    }
  }, 60000);

  it('lets an editor retry a failed published source without changing the original or embedding unchanged text', async () => {
    const page = {
      title: 'Biển',
      about: ['Đi biển'],
      special: [],
      included: [],
      excluded: [],
      itinerary: [],
      schedule: [],
      scheduleDescription: [],
      team: [],
    };
    catalog.listPublicTours.mockImplementation(({ locale }) =>
      of({ items: locale === 'vi' ? [tours[0]] : [] }),
    );
    catalog.getPublicTour.mockImplementation(() => of({ ...tours[0], page }));
    jest.mocked(global.fetch).mockResolvedValueOnce(Response.error());
    await knowledge.sync();
    const source = await findKnowledge(
      (item) => item.path === tours[0].publicPath,
    );
    expect(source).toMatchObject({ status: 'failed', chunks: 0, kind: 'tour' });
    expect(
      (
        await manage('/bulk-enable', 'POST', {
          items: [{ id: source.id, updatedAt: source.updatedAt }],
        })
      ).status,
    ).toBe(409);
    const path = '/' + source.id;
    expect((await manage(path, 'PUT', guide)).status).toBe(404);
    expect((await manage(path, 'DELETE')).status).toBe(404);
    expect(
      (await manage(path + '/enabled', 'PUT', { enabled: false })).status,
    ).toBe(404);
    expect(
      (await manage(path + '/sync', 'POST', undefined, reader)).status,
    ).toBe(403);
    expect((await manage(path + '/sync', 'POST')).ok).toBe(true);
    expect(await (await manage(path)).json()).toMatchObject({
      item: { status: 'ready', chunks: 1 },
      content: 'Đi biển',
    });
    expect(outbound).toHaveLength(1);
    expect((await manage(path + '/sync', 'POST')).ok).toBe(true);
    expect(outbound).toHaveLength(1);
    page.about = ['Lịch mới'];
    expect(
      await (
        await manage('/preview', 'POST', { locale: 'vi', query: 'đi biển' })
      ).json(),
    ).toEqual({ items: [] });
  });

  it('indexes changed chunks only and verifies the selected tour before citing', async () => {
    await db.query('DELETE FROM knowledge_documents WHERE source_key=$1', [
      'trip-1',
    ]);
    const page = {
      special: [],
      included: [],
      excluded: [],
      itinerary: [],
      schedule: [],
      scheduleDescription: [],
      team: [],
      title: 'Hạ Long',
      about: ['Tắm biển', 'Nghỉ ngơi'],
      cardProperties: [{ label: 'Đón tại Tuần Châu', detail: '' }],
      durationDays: 2,
      durationNights: 1,
      layout: { blocks: [{ hidden: true, title: 'SECRET' }] },
    };
    catalog.listPublicTours.mockImplementation(({ locale }) =>
      of({ items: locale === 'vi' ? [tours[0]] : [] }),
    );
    catalog.getPublicTour.mockImplementation(() => of({ ...tours[0], page }));
    await knowledge.sync();
    expect(JSON.stringify(outbound)).not.toContain('SECRET');
    const calls = outbound.length;
    expect(await db.runMigrations()).toHaveLength(0);
    await knowledge.sync();
    expect(outbound).toHaveLength(calls);
    page.about[1] = 'Ăn tối';
    await knowledge.sync();
    expect(outbound.at(-1)?.input).toHaveLength(1);
    outputs.push(retrieve, answer);
    expect(await (await send(input)).json()).toMatchObject({
      reply: { sources: [{ path: tours[0].publicPath }] },
    });
    expect(JSON.stringify(outbound.at(-1))).toContain('Tắm biển');
    expect(JSON.stringify(outbound.at(-1))).toContain('Đón tại Tuần Châu');
    expect(JSON.stringify(outbound.at(-1))).toContain('2 ngày 1 đêm');
    const excluded = { items: ['Đưa đón tại nhà riêng'] };
    Object.assign(page, { excluded: [excluded] });
    await knowledge.sync();
    outputs.push(
      tool('retrieve_knowledge', {
        query: 'Đưa đón tại nhà riêng',
        slug: 'trip-1',
      }),
      answer,
    );
    await send(input);
    expect(JSON.stringify(outbound.at(-1)?.input.at(-1))).toContain(
      'Không bao gồm: Đưa đón tại nhà riêng',
    );
    Object.assign(page, { excluded: [] });

    page.about = [
      'Tắm biển',
      'Ăn tối',
      'Suối nước nóng',
      'Đi bộ',
      'Cắm trại',
      'Lặn biển',
    ];
    await knowledge.sync();
    outputs.push(
      tool('retrieve_knowledge', { query: 'Suối nước nóng', slug: 'trip-1' }),
      answer,
    );
    await send(input);
    const finalInput = outbound.at(-1)?.input.at(-1) as { output: string };
    const excerpts = JSON.parse(finalInput.output);
    expect(excerpts).toHaveLength(4);
    expect(excerpts[0].excerpt).toBe('Suối nước nóng');
    page.about = [];
    outputs.push(retrieve, answer);
    expect(await (await send(input)).json()).toMatchObject({
      reply: { sources: [], contact: true },
    });
  });

  it('resolves the latest published page link and excludes removed translations even before reindex', async () => {
    await db.query("DELETE FROM knowledge_documents WHERE source_type='page'");
    let path = '/pages/beach';
    let live = true;
    website.listPublicWebsiteLinks.mockImplementation(() =>
      of({ paths: live ? { 'trip-1': path } : {} }),
    );
    website.getPublicWebsitePage.mockImplementation(({ locale }) =>
      of({
        id: 'trip-1',
        locale,
        path,
        page: {
          title: 'Policy',
          description: locale === 'vi' ? 'Bãi biển' : 'Beach rules',
          blocks: [{ hidden: true, text: 'SECRET' }],
        },
      }),
    );
    catalog.listPublicTours.mockReturnValue(of({ items: [] }));
    const consumer = new KnowledgeConsumer(db, knowledge, {
      sendCommand: async (
        topic: string,
        payload: Parameters<KnowledgeConsumer['index']>[0],
      ) => consumer.index(payload),
    } as unknown as KafkaService);

    for (const locale of ['vi', 'en'] as const) {
      await consumer.receive({
        kind: 'page',
        key: 'trip-1',
        locale,
        version: 1,
        removed: false,
      });
    }

    await consumer.flush(new Date(Date.now() + 31000));
    expect(outbound).toHaveLength(2);
    path = '/pages/new';
    await knowledge.sync();
    expect(outbound).toHaveLength(2);
    const lookup = tool('retrieve_knowledge', { query: 'beach', slug: null });
    outputs.push(lookup, answer);
    expect(await (await send({ ...input, locale: 'en' })).json()).toMatchObject(
      { reply: { sources: [{ path }] } },
    );
    expect(JSON.stringify(outbound.at(-1))).toContain('Beach rules');
    expect(JSON.stringify(outbound.at(-1))).not.toMatch(/SECRET|Bãi biển/);
    live = false;
    outputs.push(lookup, answer);
    expect(await (await send(input)).json()).toMatchObject({
      reply: { sources: [], contact: true },
    });
  });

  const departures = [1, 2].map((index) => ({
    id: 'fd5bfd26-b331-4b5b-a396-b969e3fd65d' + index,
    code: 'KH-' + index,
    departureDate: '2099-06-12',
  }));
  const selection = {
    slug: 'trip-1',
    departureId: departures[1].id,
    adultCount: 2,
    childCount: 0,
    infantCount: 1,
  };
  const quote = {
    ...selection,
    publicPath: tours[0].publicPath,
    title: 'Hạ Long',
    departureCode: 'KH-2',
    departureDate: departures[1].departureDate,
    remainingSeats: 3,
    priceVnd: 1500000,
    infantPriceVnd: 0,
    totalVnd: 3000000,
  };
  it('directs large groups to staff without turning the adult fare into a total', async () => {
    catalog.quotePublicDeparture.mockReturnValueOnce(
      of({
        ...quote,
        adultCount: 19,
        totalVnd: undefined,
        issue: 'largeGroup',
      }),
    );
    outputs.push(tool('quote_departure', { useSelection: true }), answer);

    const { reply } = (await (
      await send({
        locale: 'vi',
        message: 'Báo giá cho đoàn 19 người lớn',
        selection: { ...selection, adultCount: 19, infantCount: 0 },
      })
    ).json()) as ChatResponse;

    expect(reply).toMatchObject({ contact: true, quotes: [] });
    expect(reply.text).toContain('3 chỗ');
    expect(reply.text).toContain('liên hệ');
    expect(outbound).toHaveLength(1);
  });

  it('does not stream unverified text while checking the quote', async () => {
    catalog.quotePublicDeparture.mockReturnValueOnce(of(quote));
    outputs.push(tool('quote_departure', { useSelection: true }), answer);

    const response = await send(
      { ...input, selection },
      { accept: 'text/event-stream' },
    );
    const events = (await response.text())
      .trim()
      .split('\n\n')
      .map((line) => JSON.parse(line.slice(6)));

    expect(events.map((event) => event.delta).join('')).toBe('');
    expect(events.at(-1).result.reply.text).toContain('3.000.000');
  });

  it('asks which tour to quote when several tours match a destination and date', async () => {
    catalog.listPublicTours.mockReturnValueOnce(
      of({ items: tours, total: tours.length }),
    );
    outputs.push(
      tool('quote_departure', {
        q: 'Hạ Long',
        date: '2099-06-12',
        adultCount: 2,
        childCount: 0,
        infantCount: 0,
      }),
      answer,
    );

    await send({
      locale: 'vi',
      message: 'Hạ Long 12/06/2099 hai người lớn giá bao nhiêu?',
    });

    const result = outbound.at(-1)?.input.at(-1) as { output: string };
    expect(JSON.parse(result.output)).toMatchObject({
      titles: ['Hạ Long 1', 'Hạ Long 2', 'Hạ Long 3'],
    });
    expect(catalog.quotePublicDeparture).not.toHaveBeenCalled();
  });

  it('quotes a unique destination and date without a selected card', async () => {
    catalog.listPublicTours.mockReturnValueOnce(
      of({ items: [tours[0]], total: 1 }),
    );
    catalog.getPublicTour.mockReturnValueOnce(
      of({ ...tours[0], departures: [departures[1]] }),
    );
    catalog.quotePublicDeparture.mockReturnValueOnce(of(quote));
    outputs.push(
      tool('quote_departure', {
        q: 'Hạ Long',
        date: '2099-06-12',
        adultCount: 2,
        childCount: 0,
        infantCount: 1,
      }),
      answer,
    );

    const response = await send({
      locale: 'vi',
      message: 'Giá Hạ Long ngày 12/06/2099 cho 2 người lớn và 1 em bé?',
    });

    expect(await response.json()).toMatchObject({ reply: { quotes: [quote] } });
    expect(catalog.quotePublicDeparture).toHaveBeenCalledWith(
      expect.objectContaining(selection),
      expect.anything(),
      expect.anything(),
    );
  });

  it('looks up seats by published departure code without guessing passenger counts', async () => {
    catalog.getPublicTour.mockReturnValueOnce(
      of({
        departures: departures.map((item, index) => ({
          ...item,
          remainingSeats: index + 2,
        })),
      }),
    );
    outputs.push(
      tool('quote_departure', {
        slug: selection.slug,
        departureId: 'KH-2',
        date: '2099-06-12',
      }),
      answer,
    );

    await send({ locale: 'vi', message: 'Chuyến KH-2 còn bao nhiêu chỗ?' });

    const result = outbound.at(-1)?.input.at(-1) as { output: string };
    expect(JSON.parse(result.output)).toMatchObject({ remainingSeats: 3 });
    expect(catalog.quotePublicDeparture).not.toHaveBeenCalled();
  });

  it('keeps the adults when only children have explicit ages', async () => {
    catalog.getPublicTour.mockReturnValueOnce(
      of({
        departures: [departures[1]],
        guestAgeRules: { adultMinAge: 12, childMinAge: 2 },
      }),
    );
    catalog.quotePublicDeparture.mockReturnValueOnce(of(quote));
    outputs.push(
      tool('quote_departure', {
        slug: selection.slug,
        date: '2099-06-12',
        adultCount: 2,
        ages: [1],
      }),
      answer,
    );

    await send({
      locale: 'vi',
      message: '2 người lớn và bé 1 tuổi hết bao nhiêu?',
    });

    expect(catalog.quotePublicDeparture.mock.calls[0]?.[0]).toMatchObject(
      selection,
    );
  });

  it('explains the confirmation step when a cart request needs a corrected quote', async () => {
    catalog.quotePublicDeparture.mockReturnValueOnce(of(quote));
    outputs.push(tool('quote_departure', { useSelection: true }), answer);

    const { reply } = (await (
      await send({
        locale: 'vi',
        message: 'Thêm chuyến này vào giỏ',
        selection,
      })
    ).json()) as ChatResponse;

    expect(reply.text).toContain('Thêm vào giỏ');
    expect(reply.text).toContain('chưa giữ chỗ');
  });

  it('corrects invented totals and seat counts before replying', async () => {
    catalog.quotePublicDeparture.mockReturnValueOnce(of(quote));
    outputs.push(tool('quote_departure', { useSelection: true }), {
      type: 'message',
      content: [
        { type: 'output_text', text: 'Tổng giá 1.500.000 đồng, còn 40 chỗ.' },
      ],
    });

    const { reply } = (await (
      await send({ ...input, selection })
    ).json()) as ChatResponse;

    expect(reply.text).toContain('3.000.000');
    expect(reply.text).toContain('3 chỗ');
    expect(reply.text).not.toContain('1.500.000');
  });

  it('lets the model phrase each verified quote while keeping the Booking card in both languages', async () => {
    for (const locale of ['vi', 'en']) {
      const remainingSeats = locale === 'vi' ? 3 : 5;
      const verified = { ...quote, remainingSeats };
      const text =
        locale === 'vi'
          ? 'Tạm tính cả nhà mình hết 3.000.000 đồng nhé. Chuyến này còn 3 chỗ.'
          : 'Your group total is VND 3,000,000. There are 5 seats left.';
      catalog.quotePublicDeparture.mockReturnValueOnce(of(verified));
      outputs.push(
        tool('quote_departure', { useSelection: true, finalLookup: true }),
        {
          type: 'message',
          content: [
            {
              type: 'output_text',
              text: text + ' \uE200cite\uE202turn0\uE201',
            },
          ],
        },
      );

      const { reply } = (await (
        await send({
          locale,
          message: locale === 'vi' ? 'Giá chuyến này?' : 'Price?',
          selection,
        })
      ).json()) as ChatResponse;
      expect(reply.text).toBe(text);
      expect(reply.quotes).toMatchObject([verified]);
      const definition = outbound
        .at(-2)
        ?.tools?.find((item) => item.name === 'quote_departure');
      expect(definition?.parameters.properties).not.toHaveProperty('simple');
      const result = outbound.at(-1)?.input.at(-1) as { output: string };
      expect(JSON.parse(result.output)).toMatchObject({
        totalVnd: 3000000,
        remainingSeats,
      });
      expect(outbound.at(-1)).toMatchObject({ tools: [] });
    }

    expect(outbound).toHaveLength(4);
    expect(catalog.quotePublicDeparture).toHaveBeenCalledTimes(2);
    expect(catalog.getPublicTour).not.toHaveBeenCalled();
  });

  it('allows one argument correction, reuses the lookup and retains verified cards at the tool limit', async () => {
    catalog.listPublicTours.mockReturnValue(of({ items: tours }));
    outputs.push(
      tool('search_tours', { durationDays: -1 }),
      ...Array(5).fill(search),
    );
    const { reply } = (await (await send(input)).json()) as ChatResponse;
    expect(reply.text).toContain('giới hạn');
    expect(reply.tours).toHaveLength(3);
    expect(catalog.listPublicTours).toHaveBeenCalledTimes(1);
  });

  it('asks for a unique trip and uses selected departure and age rules at departure', async () => {
    catalog.getPublicTour.mockReturnValue(
      of({
        slug: 'trip-1',
        departures,
        guestAgeRules: { childMinAge: 3, adultMinAge: 12 },
      }),
    );
    catalog.quotePublicDeparture.mockReturnValue(of(quote));
    outputs.push(
      tool('quote_departure', { slug: 'trip-1', date: '2099-06-12' }),
      answer,
    );
    expect(await (await send(input)).json()).toMatchObject({
      reply: { quotes: [] },
    });
    expect(catalog.quotePublicDeparture).not.toHaveBeenCalled();
    expect(JSON.stringify(outbound.at(-1))).toContain('KH-2');
    outputs.push(tool('quote_departure', { useSelection: true }), answer);
    expect(await (await send({ ...input, selection })).json()).toMatchObject({
      reply: { quotes: [quote] },
    });
    expect(catalog.quotePublicDeparture.mock.calls[0][0]).toMatchObject({
      ...selection,
      locale: 'vi',
    });
    outputs.push(
      tool('quote_departure', { useSelection: true, ages: [2, 3, 11, 12] }),
      answer,
    );
    await send({ ...input, selection });
    expect(catalog.quotePublicDeparture.mock.calls[1][0]).toMatchObject({
      adultCount: 1,
      childCount: 2,
      infantCount: 1,
    });
  });

  const benchmark = process.env['ASSISTANT_BENCHMARK'];
  const measure = benchmark === 'mock' || benchmark === 'live' ? it : it.skip;

  measure(
    'benchmarks five fixed assistant scenarios',
    async () => {
      const live = benchmark === 'live';
      const previous = { ...agentConfig };
      const samples: object[] = [];
      const page = {
        title: 'Hạ Long',
        special: [],
        included: [],
        excluded: [],
        itinerary: [],
        schedule: [],
        scheduleDescription: [],
        team: [],
        about: ['Tắm biển tại Bãi Cháy'],
      };
      const simulated = jest.mocked(global.fetch).getMockImplementation();

      if (!simulated) {
        throw new Error('Missing provider mock');
      }

      let providerCalls = 0;
      let embeddings = 0;
      let tokens = 0;
      let outputTokens = 0;

      if (live) {
        const key = process.env['OPENAI_API_KEY'];

        if (!key) {
          throw new Error('Provide OPENAI_API_KEY for live measurements');
        }

        agentConfig.API_KEY = key;
      }

      agentConfig.MODEL = process.env['AI_AGENT_MODEL'] || previous.MODEL;
      jest
        .mocked(global.fetch)
        .mockImplementation(async (endpoint, options) => {
          if (String(endpoint).startsWith(address)) {
            return real(endpoint, options);
          }
          if (String(endpoint).endsWith('/responses')) {
            providerCalls++;
          } else {
            embeddings++;
          }

          const response = await (live ? real : simulated)(
            endpoint,
            options,
          ).catch((error: Error) => {
            process.stderr.write(
              'Benchmark transport: ' +
                error.name +
                ' ' +
                (error.cause as { code?: string })?.code +
                '\n',
            );
            throw error;
          });

          if (live && !response.ok) {
            const body = (await response.clone().json()) as {
              error?: { code?: string };
            };
            process.stderr.write(
              'Benchmark provider: ' +
                response.status +
                ' ' +
                body.error?.code +
                '\n',
            );
          }
          if (live && response.ok) {
            const { usage } = (await response.clone().json()) as {
              usage: {
                input_tokens?: number;
                prompt_tokens?: number;
                output_tokens?: number;
              };
            };
            tokens += usage.input_tokens ?? usage.prompt_tokens ?? 0;
            outputTokens += usage.output_tokens ?? 0;
          } else if (!live) {
            tokens += countTokens(String(options?.body));
          }

          return response;
        });

      try {
        const compare = tool('compare_group', {
          q: 'Hạ Long',
          adultCount: 2,
          childCount: 0,
          infantCount: 1,
          maxTotal: 3000000,
        });
        const cases = [
          { id: 'search', message: 'Tìm tour Hạ Long 2 ngày', call: search },
          {
            id: 'group',
            message:
              'Tìm tour Hạ Long cho 2 người lớn và 1 em bé, không trẻ em, tổng cả đoàn tối đa 3 triệu đồng',
            call: compare,
          },
          {
            id: 'quote',
            message: 'Tổng giá và chỗ còn lại của chuyến đang chọn?',
            call: tool('quote_departure', { useSelection: true }),
          },
          {
            id: 'rag',
            message: 'Tour này có hoạt động gì ở Bãi Cháy?',
            call: tool('retrieve_knowledge', {
              query: 'Bãi Cháy',
              slug: 'trip-1',
            }),
          },
          {
            id: 'history',
            message: 'Đổi sang Hạ Long, vẫn đi 2 ngày nhé',
            call: search,
          },
        ];
        const history = [
          'Tìm tour Đà Lạt',
          'Đi 3 ngày',
          'Đổi thành 2 ngày',
          'Chuyển qua Nha Trang',
        ].flatMap((text) => [
          { role: 'user', text },
          { role: 'assistant', text: 'Đã ghi nhận.' },
        ]);
        catalog.listPublicTours.mockImplementation(({ locale }) =>
          of({ items: locale === 'vi' ? [tours[0]] : [] }),
        );
        catalog.getPublicTour.mockReturnValue(
          of({ ...tours[0], departures: [departures[1]], page }),
        );
        catalog.quotePublicDeparture.mockReturnValue(of(quote));
        catalog.compareGroupTours.mockReturnValue(of({ quotes: [quote] }));
        await knowledge.sync();

        for (const { id, message, call } of cases) {
          for (const method of Object.values(catalog)) {
            method.mockClear();
          }

          providerCalls = embeddings = tokens = outputTokens = 0;
          const args = JSON.parse(call.arguments);

          if (!process.env['ASSISTANT_BASELINE']) {
            args.finalLookup = true;
          }

          outputs.splice(0, outputs.length, tool(call.name, args), answer);
          const start = Date.now();
          const { reply } = (await (
            await send({
              message,
              locale: 'vi',
              selection: ['quote', 'rag'].includes(id) ? selection : undefined,
              history: id === 'history' ? history : [],
              summary:
                id === 'history'
                  ? history
                      .filter((h) => h.role === 'user')
                      .map((h) => h.text)
                      .join('\n')
                  : '',
            })
          ).json()) as ChatResponse;
          const grpc = Object.values(catalog).reduce(
            (n, method) => n + method.mock.calls.length,
            0,
          );
          const valid =
            id === 'rag'
              ? reply.sources[0]?.path === tours[0].publicPath
              : id === 'quote' || id === 'group'
                ? reply.quotes[0]?.totalVnd === 3000000
                : reply.tours[0]?.slug === 'trip-1' &&
                  catalog.listPublicTours.mock.calls[0]?.[0].filters
                    .durationDays === 2;
          samples.push({
            id,
            valid,
            ms: Date.now() - start,
            providerCalls,
            embeddings,
            grpc,
            tokens,
            outputTokens: live ? outputTokens : undefined,
          });
        }

        process.stdout.write(
          JSON.stringify({ benchmark, model: agentConfig.MODEL, samples }) +
            '\n',
        );
        expect(samples).toHaveLength(5);
        expect(samples).toEqual(
          expect.arrayContaining(
            cases.map(({ id }) => expect.objectContaining({ id, valid: true })),
          ),
        );
      } finally {
        Object.assign(agentConfig, previous);
      }
    },
    200000,
  );

  it('keeps numbered tours across follow-ups, carries filters and clears them for a new trip', async () => {
    catalog.listPublicTours.mockReturnValue(of({ items: tours }));
    catalog.getPublicTour.mockReturnValue(of({ departures: [] }));
    outputs.push(
      search,
      answer,
      answer,
      tool('quote_departure', { position: 2 }),
      answer,
      tool('search_tours', { q: 'Nha Trang' }),
      answer,
      tool('search_tours', { newTrip: true, q: 'Hue' }),
      answer,
    );
    const first = (await (await send(input)).json()) as ChatResponse;
    const more = (await (
      await send({ ...input, summary: first.summary, message: 'Cảm ơn' })
    ).json()) as ChatResponse;
    await send({
      ...input,
      summary: more.summary,
      message: 'Tour thứ hai còn chỗ không?',
    });
    expect(catalog.getPublicTour.mock.calls[0]?.[0]).toMatchObject({
      slug: 'trip-2',
    });
    const next = (await (
      await send({
        ...input,
        summary: more.summary,
        message: 'Thế còn Nha Trang?',
      })
    ).json()) as ChatResponse;
    expect(catalog.listPublicTours.mock.calls[1][0].filters).toMatchObject({
      q: 'Nha Trang',
      durationDays: 2,
    });
    await send({
      ...input,
      summary: next.summary,
      message: 'Chuyến đi mới đến Huế',
    });
    expect(
      catalog.listPublicTours.mock.calls[2][0].filters.durationDays,
    ).toBeUndefined();
  });

  it('keeps the original list when a follow-up quotes only the second option', async () => {
    catalog.listPublicTours.mockReturnValue(
      of({
        items: tours.map((item, index) => ({
          ...item,
          departureId: departures[index]?.id,
        })),
      }),
    );
    catalog.quotePublicDeparture.mockReturnValue(
      of({ ...quote, slug: 'trip-2' }),
    );
    outputs.push(
      search,
      answer,
      tool('quote_departure', {
        position: 2,
        adultCount: 2,
        childCount: 0,
        infantCount: 1,
        finalLookup: true,
      }),
      answer,
      tool('quote_departure', { position: 1 }),
      answer,
    );
    const first = (await (await send(input)).json()) as ChatResponse;
    const second = (await (
      await send({
        ...input,
        summary: first.summary,
        message: 'Báo giá tour thứ hai',
      })
    ).json()) as ChatResponse;
    await send({
      ...input,
      summary: second.summary,
      message: 'So với tour đầu tiên thì sao?',
    });
    expect(catalog.quotePublicDeparture.mock.calls[1]?.[0]).toMatchObject({
      slug: 'trip-1',
      departureId: departures[0].id,
      adultCount: 2,
      infantCount: 1,
    });
  });

  it('compares numbered cards in request order with fresh seats and no stale prices', async () => {
    const choices = tours
      .slice(0, 2)
      .map(({ slug }, i) => ({ slug, departureId: departures[i].id }));
    const summary = JSON.stringify({
      version: 1,
      choices,
      needs: { adultCount: 2, childCount: 0, infantCount: 1 },
    });
    catalog.getTourProfiles.mockReturnValue(
      of({
        items: [
          {
            slug: 'trip-2',
            title: 'Second',
            path: '/second',
            durationDays: 2,
            highlights: ['Bơi ở biển'],
            averageRating: 4.5,
            reviewCount: 2,
            totalVnd: 3000000,
            departure: {
              id: departures[1].id,
              departureDate: quote.departureDate,
              priceVnd: 1500000,
              remainingSeats: 3,
            },
          },
          {
            slug: 'trip-1',
            title: 'First',
            path: '/first',
            highlights: [],
            reviewCount: 0,
          },
        ],
      }),
    );
    outputs.push(tool('compare_tours', { positions: [2, 1] }), answer);
    const response = (await (
      await send({ ...input, summary })
    ).json()) as ChatResponse;
    expect(response.reply.comparison?.items).toMatchObject([
      {
        position: 2,
        title: 'Second',
        averageRating: 4.5,
        remainingSeats: 3,
        totalVnd: 3000000,
        highlight: 'Bơi ở biển',
      },
      {
        position: 1,
        title: 'First',
        reviewCount: 0,
        issue: 'unavailableDeparture',
      },
    ]);
    expect(response.reply.comparison?.items[1].priceVnd).toBeUndefined();
    expect(catalog.quotePublicDeparture).not.toHaveBeenCalled();
    expect(catalog.getTourProfiles.mock.calls[0][0].party).toEqual({
      adultCount: 2,
      childCount: 0,
      infantCount: 1,
    });
    expect(catalog.getTourProfiles.mock.calls[0][0].choices).toEqual([
      choices[1],
      choices[0],
    ]);
  });

  it('compares whole-party totals from Booking including infants, and stops on failure', async () => {
    const compare = tool('compare_group', {
      q: 'Hạ Long',
      maxTotal: 3000000,
      adultCount: 2,
      childCount: 0,
      infantCount: 1,
    });
    catalog.compareGroupTours.mockReturnValue(of({ quotes: [quote] }));
    outputs.push(compare, answer);
    expect(await (await send(input)).json()).toMatchObject({
      reply: { quotes: [quote], tours: [] },
    });
    expect(catalog.compareGroupTours).toHaveBeenCalledTimes(1);
    expect(catalog.compareGroupTours.mock.calls[0][0]).toMatchObject({
      adultCount: 2,
      childCount: 0,
      infantCount: 1,
      maxTotal: 3000000,
      filters: { q: 'Hạ Long' },
    });
    expect(catalog.quotePublicDeparture).not.toHaveBeenCalled();
    expect(catalog.listPublicTours).not.toHaveBeenCalled();
    catalog.compareGroupTours.mockImplementation(() => {
      throw new Error('offline');
    });
    outputs.push(compare, answer);
    expect(await (await send(input)).json()).toMatchObject({
      reply: { quotes: [], contact: true },
    });
    expect(outbound).toHaveLength(3);
  });

  const alice = randomUUID();
  const bob = randomUUID();
  const account = (
    path: string,
    userId: string = alice,
    method = 'GET',
    body?: object,
  ) =>
    fetch(address + '/account/assistant/' + path, {
      method,
      headers: { 'content-type': 'application/json', 'x-test-user': userId },
      body: JSON.stringify(body),
    });
  const speak = (
    conversationId?: string,
    userId: string = alice,
    message = 'xin chào',
  ) =>
    account('messages', userId, 'POST', {
      locale: 'vi',
      message,
      conversationId,
    });

  it('cancels generation on disconnect without saving a partial member conversation', async () => {
    const user = randomUUID();
    const controller = new AbortController();
    const started = new Promise<void>((resolve) => {
      providerStarted = resolve;
    });
    const cancelled = new Promise<void>((resolve) => {
      waitForCancellation = resolve;
    });
    const request = fetch(address + '/account/assistant/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'text/event-stream',
        'x-test-user': user,
      },
      body: JSON.stringify({ locale: 'en', message: 'Find a tour' }),
      signal: controller.signal,
    }).catch(() => undefined);
    await started;
    const duplicate = await fetch(address + '/account/assistant/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-test-user': user },
      body: JSON.stringify({ locale: 'en', message: 'Find a tour' }),
    });
    expect(duplicate.status).toBe(429);
    controller.abort();
    await Promise.all([request, cancelled]);
    const list = (await (
      await account('conversations', user)
    ).json()) as ConversationList;
    expect(list.items).toHaveLength(0);
  }, 10000);

  describePostgres('Assistant cart confirmation', () => {
    it('only saves a verified departure when the customer confirms the card', async () => {
      const fixture = bookingFixture();
      const customer = randomUUID();

      try {
        await fixture.initialize();
        await fixture.postgres.query(
          `INSERT INTO tour_locales (tour_id, locale, version, draft_page, published_page, published_at)
           VALUES ($1, 'vi', 1, '{}', '{}', now())`,
          [fixture.tourId],
        );
        const base = await fixture.start({
          now: () => new Date('2030-01-11T03:00:00.000Z'),
          permissions: () => [],
          http: { controllers: [CustomerCartController] },
          rpc: {
            controllers: [CartController, CatalogController],
            providers: [
              CartService,
              CartRepository,
              CatalogService,
              CatalogRepository,
            ],
          },
        });
        const booking =
          fixture.client.getService<CatalogServiceClient>(CATALOG_SERVICE_NAME);
        catalog.getPublicTour.mockImplementationOnce(booking.getPublicTour);
        catalog.quotePublicDeparture.mockImplementationOnce(
          booking.quotePublicDeparture,
        );
        const cart = (body?: object) =>
          real(base + '/account/cart', {
            method: body ? 'PUT' : 'GET',
            headers: {
              'Content-Type': 'application/json',
              'x-test-actor': customer,
            },
            body: JSON.stringify(body),
          });
        const choice = {
          slug: 'mountain-tour',
          departureId: fixture.departureId,
          adultCount: 2,
          childCount: 0,
          infantCount: 0,
        };

        expect(await (await cart()).json()).toEqual({ items: [] });
        outputs.push(tool('quote_departure', { useSelection: true }), answer);
        const response = await account('messages', customer, 'POST', {
          locale: 'vi',
          message: 'Thêm chuyến này vào giỏ',
          selection: choice,
        });
        const { reply } = (await response.json()) as ChatResponse;
        expect(reply.quotes).toMatchObject([
          { ...choice, totalVnd: 15800000, remainingSeats: 16 },
        ]);
        expect(await (await cart()).json()).toEqual({ items: [] });

        const { departureDate, priceVnd, totalVnd } = reply.quotes[0];
        const confirmation = await cart({
          ...choice,
          locale: 'vi',
          departureDate,
          priceVnd,
          totalVnd,
        });
        expect(await confirmation.json()).toMatchObject({ status: 'saved' });
        expect(await (await cart()).json()).toMatchObject({
          items: [{ ...choice, totalVnd }],
        });
      } finally {
        await fixture.close();
      }
    }, 20000);
  });

  it('scopes history and renewal to one account and conversation for 90 days', async () => {
    outputs.push(answer, answer, answer);
    expect((await account('messages', alice, 'POST', input)).status).toBe(400);
    const first = (await (await speak()).json()) as ChatResponse;
    const second = (await (await speak()).json()) as ChatResponse;
    const path = 'conversations/' + first.conversationId;
    expect(first.conversationId).toBeTruthy();
    expect((await account(path, bob)).status).toBe(404);
    expect((await speak(first.conversationId, bob)).status).toBe(404);
    expect((await account(path, bob, 'DELETE')).status).toBe(404);
    expect((await account(path, '')).status).toBe(401);
    await db.query(
      "UPDATE conversations SET updated_at=now()-interval '89 days' WHERE user_id=$1",
      [alice],
    );
    await speak(first.conversationId);
    await db.query(
      "UPDATE conversations SET updated_at=updated_at-interval '2 days' WHERE user_id=$1",
      [alice],
    );
    expect(
      ((await (await account('conversations')).json()) as ConversationList)
        .items,
    ).toHaveLength(1);
    expect(
      ((await (await account(path)).json()) as Conversation).turns,
    ).toHaveLength(2);
    expect(
      (await account('conversations/' + second.conversationId)).status,
    ).toBe(404);
    expect((await account(path, alice, 'DELETE')).ok).toBe(true);
    expect((await account(path)).status).toBe(404);
    expect((await speak(first.conversationId)).status).toBe(404);
  });

  it('saves only confirmed preferences and isolates them from chat deletion', async () => {
    const suggest = tool('suggest_preference', { text: 'thích đi biển' });
    outputs.push(suggest, answer, answer, answer, answer);
    const proposed = (await (
      await speak(undefined, alice, 'Tôi thích đi biển')
    ).json()) as ChatResponse;
    const preference = proposed.reply.preference;

    if (!preference) {
      throw new Error('No suggestion');
    }

    expect(preference.text).toBe('thích đi biển');
    expect(await (await account('preferences')).json()).toMatchObject({
      items: [],
    });
    await speak(undefined, alice, 'Gợi ý tour');
    expect(JSON.stringify(outbound.at(-1))).not.toContain('đi biển');
    const path = 'preferences/' + preference.id;
    expect((await account(path, bob, 'PUT')).status).toBe(404);
    expect((await account(path, alice, 'PUT')).ok).toBe(true);
    await account('conversations/' + proposed.conversationId, alice, 'DELETE');
    expect(await (await account('preferences')).json()).toMatchObject({
      items: [preference],
    });
    expect(await (await account('preferences', bob)).json()).toMatchObject({
      items: [],
    });
    await speak(undefined, alice, 'Gợi ý tour');
    expect(JSON.stringify(outbound.at(-1))).toContain('đi biển');
    expect((await account(path, bob, 'DELETE')).status).toBe(404);
    expect((await account(path, alice, 'DELETE')).ok).toBe(true);
    await speak(undefined, alice, 'Gợi ý tour');
    expect(JSON.stringify(outbound.at(-1))).not.toContain('đi biển');
    outputs.push(suggest);
    expect(
      ((await (await send(input)).json()) as ChatResponse).reply.preference,
    ).toBeFalsy();
  });

  it('respects changes of interest and uses only matching preferences for specific searches', async () => {
    const customer = randomUUID();
    outputs.push(tool('suggest_preference', { text: 'beach' }), answer);
    const proposal = (await (
      await speak(undefined, customer, 'I like the beach')
    ).json()) as ChatResponse;
    const path = 'preferences/' + proposal.reply.preference?.id;
    expect((await account(path, customer, 'PUT')).ok).toBe(true);

    for (const [locale, message, relevant] of [
      ['vi', 'Gợi ý cho tôi', true],
      ['vi', 'Gợi ý tour nhưng tránh biển', false],
      ['en', 'Recommend a trip', true],
      ['en', 'Suggest a trip but avoid the coast', false],
      ['en', 'A beach trip', true],
      ['en', 'A mountain trip', false],
      ['en', 'What about tomorrow?', false],
    ] as const) {
      outputs.push(answer);
      const response = await account('messages', customer, 'POST', {
        locale,
        message,
      });
      expect(response.ok).toBe(true);
      const context = outbound.at(-1)?.input.slice(0, -1);
      expect(JSON.stringify(context).includes('beach')).toBe(relevant);
    }
  });

  it('keeps bounded redacted context while retaining history and measuring each provider call', async () => {
    const previous = await db.query(
      'SELECT count(*)::int AS count FROM token_usage WHERE input_tokens=40 AND output_tokens=10',
    );
    outputs.push(...Array(7).fill(answer), search, answer);
    const first = (await (
      await speak(undefined, alice, 'Hạ Long 0912345678')
    ).json()) as ChatResponse;

    for (let index = 0; index < 6; index++) {
      await speak(
        first.conversationId,
        alice,
        'tin ' + index + ' a@example.org ' + 'a'.repeat(600),
      );
    }

    const latest = outbound.at(-1);

    if (!latest) {
      throw new Error('Missing response');
    }

    expect(latest.input.length).toBeLessThanOrEqual(10);
    expect(JSON.stringify(latest)).toContain('Hạ Long');
    expect(JSON.stringify(latest)).not.toMatch(/0912345678|example.org/);
    expect(
      (
        (await (
          await account('conversations/' + first.conversationId)
        ).json()) as Conversation
      ).turns,
    ).toHaveLength(7);
    catalog.listPublicTours.mockReturnValue(of({ items: tours }));
    const result = (await (
      await send({ ...input, summary: 'Hà Nội a@example.org' })
    ).json()) as ChatResponse;
    expect(result.summary).toContain('Hà Nội');
    expect(result.summary).not.toContain('example.org');
    expect(JSON.stringify(outbound.at(-1))).not.toMatch(
      /0912345678|example.org/,
    );
    const after = await db.query(
      'SELECT count(*)::int AS count FROM token_usage WHERE input_tokens=40 AND output_tokens=10',
    );
    expect(after[0].count - previous[0].count).toBe(9);
  });

  it('keeps a Vietnamese message within the token budget even when UTF-8 bytes would exceed it', async () => {
    const previous = agentConfig.MAX_TOKENS;
    agentConfig.MAX_TOKENS = 4000;

    try {
      outputs.push(answer);
      const response = await send({
        ...input,
        message: 'Tư vấn Đà Lạt. '.repeat(50),
      });
      expect(await response.json()).toMatchObject({
        reply: { text: 'Bạn muốn đi đâu?' },
      });
    } finally {
      agentConfig.MAX_TOKENS = previous;
    }
  });

  it('retries a temporary connection error once and stops on the turn deadline', async () => {
    const previous = agentConfig.TURN_TIMEOUT_MS;
    const request = jest.mocked(global.fetch);
    const original = request.getMockImplementation();

    if (!original) {
      throw new Error('Missing provider mock');
    }

    let attempts = 0;
    request.mockImplementation(async (endpoint, init) => {
      if (String(endpoint).startsWith(address)) {
        return real(endpoint, init);
      }

      attempts++;

      if (attempts === 1) {
        throw new TypeError('connection reset');
      }
      if (attempts > 2) {
        return new Promise<Response>((_, reject) =>
          init?.signal?.addEventListener(
            'abort',
            () => reject(init.signal?.reason),
            { once: true },
          ),
        );
      }

      return original(endpoint, init);
    });

    try {
      outputs.push(answer);
      expect(await (await send(input)).json()).toMatchObject({
        reply: { text: 'Bạn muốn đi đâu?' },
      });
      agentConfig.TURN_TIMEOUT_MS = 100;
      expect(await (await send(input)).json()).toMatchObject({
        reply: { text: expect.stringContaining('thời gian') },
      });
      expect(attempts).toBe(3);
    } finally {
      agentConfig.TURN_TIMEOUT_MS = previous;
    }
  });

  it('paces guests instead of locking them out for the day without verification keys', async () => {
    chatConfig.set('TURNSTILE_SECRET_KEY', '');
    limits.guestDailyLimit = 1;
    outputs.push(answer, answer);
    expect((await send(input)).ok).toBe(true);
    expect((await send(input)).ok).toBe(true);
    expect((await send(input)).status).toBe(429);
    expect(outbound).toHaveLength(2);
  });

  it('checks a new guest on the same IP and resumes only after verification', async () => {
    limits.guestIpDailyLimit = 1;
    outputs.push(answer, answer, answer);
    const guest = { 'x-guest-id': randomUUID() };
    expect((await send(input)).ok).toBe(true);
    expect((await send(input, guest)).status).toBe(428);
    expect(
      (await send(input, { ...guest, 'x-turnstile-token': 'invalid' })).status,
    ).toBe(428);
    expect(outbound).toHaveLength(1);
    expect(
      (await send(input, { ...guest, 'x-turnstile-token': 'valid' })).ok,
    ).toBe(true);
    expect((await send(input, guest)).ok).toBe(true);
    expect(outbound).toHaveLength(3);
  });

  it.each([
    'Ní viết HTML được không?',
    'html giới thiệu ngắn gọn thôi',
    'Write a Python script for me',
    'Viết code cho website du lịch',
  ])(
    'redirects unrelated development requests before calling the model: %s',
    async (message) => {
      const response = await send({
        ...input,
        message,
        history: [
          { role: 'user', text: 'Viết HTML' },
          { role: 'assistant', text: 'Bạn muốn làm trang web kiểu gì?' },
        ],
      });
      const result = (await response.json()) as ChatResponse;
      expect(result.reply.text).toContain('du lịch');
      expect(outbound).toHaveLength(0);
    },
  );

  it.each([
    'Làm sao để đặt tour trên website?',
    'Tour Manila có giá 10000 PHP không?',
    'Tour https://example.org/hanoi.html còn chỗ không?',
    'Có code giảm giá cho tour Huế không?',
  ])('keeps travel questions in scope: %s', async (message) => {
    outputs.push(answer);
    const result = await send({ ...input, message });

    expect(result.ok).toBe(true);
    expect(outbound).toHaveLength(1);
  });

  it('limits a chat before contacting the provider again', async () => {
    limits.guestPerMinute = 2;

    for (let count = 0; count < 2; count++) {
      outputs.push(answer);
      expect((await send(input)).ok).toBe(true);
    }

    const blocked = await send(input);
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(outbound).toHaveLength(2);
  });

  it('does not send contact info from page data or tool arguments back to the provider', async () => {
    outputs.push(tool('search_tours', { q: 'hello@example.com' }), answer);
    catalog.listPublicTours.mockReturnValue(of({ items: tours }));
    await send({ ...input, selection: { slug: '0912345678' } });
    expect(JSON.stringify(outbound)).not.toMatch(/example.com|0912345678/);
  });
});

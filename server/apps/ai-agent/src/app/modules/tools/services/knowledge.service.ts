import type { KnowledgeChange } from '@common/interfaces/kafka/knowledge.dto';
import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  ConflictException,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import {
  CATALOG_SERVICE_NAME,
  type CatalogServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import { AgentConfiguration } from '@ai-agent/config/agent.configuration';
import type {
  KnowledgeBatch,
  KnowledgeToggle,
  KnowledgeQuery,
  KnowledgeMatch,
} from '@common/interfaces/grpc/ai-agent/v1/ai-agent';
import {
  requestGrpcReadData,
  type GrpcCallContext,
} from '@common/utils/rpc.util';
import {
  OpenAiService,
  type TurnBudget,
} from '@ai-agent/agent/services/open-ai.service';
import { redact } from '@ai-agent/agent/domain/contact-redaction';
import {
  WEBSITE_CONTENT_SERVICE_NAME,
  type WebsiteContentServiceClient,
} from '@common/interfaces/grpc/identity/v1/identity';
import {
  tourChunks,
  pageTarget,
  pageChunks,
  chunks,
} from '@ai-agent/tools/document';
import { InvalidArguments } from '@ai-agent/tools/tool-definitions';
import { KnowledgeCache } from '@ai-agent/tools/services/knowledge-cache.service';
import { KnowledgeRepository } from '@ai-agent/tools/repositories/knowledge.repository';
import {
  ToolsRepository,
  type Document,
  type SourceKey,
} from '@ai-agent/tools/repositories/tools.repository';
import type { Turn } from '@ai-agent/tools/services/tools.service';

type VerifiedDocument = Document & {
  facts?: string;
  excluded?: string[];
};

@Injectable()
export class KnowledgeService
  implements OnApplicationBootstrap, OnModuleInit, OnModuleDestroy
{
  private content!: WebsiteContentServiceClient;
  private catalog!: CatalogServiceClient;
  private timer?: NodeJS.Timeout;
  private readonly shutdown = new AbortController();
  private readonly logger = new Logger(KnowledgeService.name);

  constructor(
    @Inject(GRPC_SERVICES.IDENTITY_SERVICE)
    private readonly identity: ClientGrpc,
    @Inject(GRPC_SERVICES.BOOKING_SERVICE) private readonly booking: ClientGrpc,
    private readonly config: AgentConfiguration,
    private readonly repository: ToolsRepository,
    private readonly documents: KnowledgeRepository,
    private readonly cache: KnowledgeCache,
    private readonly provider: OpenAiService,
  ) {}

  onModuleInit() {
    this.content = this.identity.getService<WebsiteContentServiceClient>(
      WEBSITE_CONTENT_SERVICE_NAME,
    );
    this.catalog =
      this.booking.getService<CatalogServiceClient>(CATALOG_SERVICE_NAME);
  }

  onApplicationBootstrap() {
    const delay = this.config.SYNC_SECONDS;

    if (!delay || !this.config.API_KEY) {
      return;
    }

    const refresh = async () => {
      try {
        await this.sync();
      } catch {
        this.logger.warn('Knowledge sync unavailable');
      }

      if (!this.shutdown.signal.aborted) {
        this.timer = setTimeout(refresh, delay * 1000);
      }
    };
    this.timer = setTimeout(refresh, 0);
  }

  onModuleDestroy() {
    this.shutdown.abort();
    clearTimeout(this.timer);
  }

  async sync() {
    const context = { signal: this.shutdown.signal };

    for (const locale of ['vi', 'en']) {
      const results = await Promise.allSettled([
        this.syncPages(locale, context),
        this.syncTours(locale, context),
      ]);

      if (results.some((item) => item.status === 'rejected')) {
        this.logger.warn('Public sources unavailable for ' + locale);
      }
    }

    const outdated = await this.documents.outdated(
      this.provider.embeddingModel,
    );

    for (const { id, version } of outdated) {
      context.signal.throwIfAborted();

      try {
        await this.activate(id, context, version);
      } catch {
        this.logger.warn('Could not update document embeddings for ' + id);
      }
    }
  }

  private async syncPages(locale: string, context: GrpcCallContext) {
    const { paths } = await requestGrpcReadData(
      this.content.listPublicWebsiteLinks,
      { locale },
      context,
    );
    await this.repository.prune('page', locale, Object.keys(paths));

    for (const [key, path] of Object.entries(paths)) {
      await this.index({ kind: 'page', key, locale }, context, path);
    }
  }

  private async syncTours(locale: string, context: GrpcCallContext) {
    const list = await requestGrpcReadData(
      this.catalog.listPublicTours,
      { locale },
      context,
    );
    const keys = list.items.map((item) => item.slug);
    await this.repository.prune('tour', locale, keys);

    for (const key of keys) {
      await this.index({ kind: 'tour', key, locale }, context);
    }
  }

  async syncSource(id: string, context: GrpcCallContext) {
    const source = await this.documents.source(id);

    if (source.kind === 'manual') {
      throw new NotFoundException();
    }
    if (!(await this.index(source, context))) {
      throw new ServiceUnavailableException('Source unavailable');
    }

    return { ok: true };
  }

  async indexChange(change: KnowledgeChange, context: GrpcCallContext) {
    const state = await this.repository.revisionFor(change);

    if (!state?.pending || state.hidden || state.revision !== change.version) {
      return;
    }
    if (!(await this.index(change, context, undefined, change.version))) {
      throw new ServiceUnavailableException('Knowledge indexing failed');
    }
  }

  private async index(
    source: SourceKey,
    context: GrpcCallContext,
    path?: string,
    expected?: number,
  ) {
    const state = await this.repository.revisionFor(source);

    if (expected === undefined && state?.scheduled) {
      return true;
    }

    const sourceRevision = expected ?? state?.revision ?? 0;
    let doc: Document | undefined;

    try {
      doc = await this.read(source, context, path);

      if (doc) {
        await this.embedDocument(doc, context, undefined, sourceRevision);

        return true;
      }
    } catch {
      this.logger.warn('Could not index ' + source.kind + ' ' + source.key);
    }

    if (!context.signal?.aborted) {
      await this.documents.markFailed(
        source,
        doc?.title ?? source.key,
        doc?.path ?? path ?? '',
        sourceRevision,
      );
    }

    return false;
  }

  private async embedDocument(
    doc: Document,
    context: GrpcCallContext,
    revision?: string,
    sourceRevision = 0,
  ) {
    const model = this.provider.embeddingModel;
    const changed = await this.repository.missing(doc, model);
    const vectors = await this.embedChunks(changed, context);

    await this.repository.replace(
      doc,
      model,
      changed,
      vectors,
      revision,
      sourceRevision,
    );
  }

  private async embedChunks(changed: string[], context: GrpcCallContext) {
    const vectors: string[] = [];

    for (let start = 0; start < changed.length; start += 32) {
      vectors.push(
        ...(await this.provider.embed(changed.slice(start, start + 32), {
          context,
          remaining: Infinity,
        })),
      );
    }

    context.signal?.throwIfAborted();

    return vectors;
  }

  private selection({ items }: KnowledgeBatch) {
    const selected = new Map(items.map(({ id, updatedAt }) => [id, updatedAt]));

    if (!items.length || items.length > 50 || selected.size !== items.length) {
      throw new BadRequestException('Invalid document selection');
    }

    return selected;
  }

  bulkDisable(batch: KnowledgeBatch) {
    return this.documents.disableBatch(this.selection(batch));
  }

  async bulkEnable(batch: KnowledgeBatch, context: GrpcCallContext) {
    const selected = this.selection(batch);
    const model = this.provider.embeddingModel;
    const rows = await this.documents.activationCandidates(
      [...selected.keys()],
      model,
    );

    if (
      rows.length !== selected.size ||
      rows.some((row) => row.updatedAt.toISOString() !== selected.get(row.id))
    ) {
      throw new ConflictException('Document selection has changed');
    }

    const pending: { id: string; content: string }[] = [];
    const documents = rows.map(({ id, version, content, stored }) => {
      const parts = chunks([content]);
      const existing = new Set(stored);

      for (const part of parts) {
        if (!existing.has(part)) {
          pending.push({ id, content: part });
        }
      }

      return { id, version, chunks: parts };
    });

    const vectors = await this.embedChunks(
      pending.map((part) => part.content),
      context,
    ).catch(() => {
      throw new ServiceUnavailableException('Document indexing failed');
    });

    await this.documents.enableBatch(
      documents,
      model,
      pending.map((part, index) => ({ ...part, vector: vectors[index] })),
    );

    return { ok: true };
  }

  async setEnabled({ id, enabled }: KnowledgeToggle, context: GrpcCallContext) {
    if (!enabled) {
      return this.documents.disable(id);
    }

    return this.activate(id, context);
  }

  private async activate(
    id: string,
    context: GrpcCallContext,
    expectedVersion?: string,
  ) {
    const source = await this.documents.source(id);

    if (source.kind !== 'manual' || !source.content) {
      throw new NotFoundException();
    }
    if (expectedVersion && source.version !== expectedVersion) {
      throw new ConflictException('Document changed before indexing');
    }

    try {
      await this.embedDocument(
        { ...source, path: '', chunks: chunks([source.content]) },
        context,
        source.version,
      );
    } catch (error) {
      if (error instanceof ConflictException) {
        throw error;
      }

      await this.documents.activationFailed(id, source.version);
      throw new ServiceUnavailableException('Document indexing failed');
    }

    return { ok: true };
  }

  private async read(
    source: SourceKey,
    context: GrpcCallContext,
    path?: string,
  ): Promise<VerifiedDocument | undefined> {
    if (source.kind === 'manual') {
      const row = await this.documents.active(source);

      if (!row) {
        return undefined;
      }

      return {
        ...source,
        title: row.title,
        path: '',
        chunks: chunks([row.content]),
      };
    }

    if (source.kind === 'page') {
      const locale = source.locale;
      const current =
        path ??
        (
          await requestGrpcReadData(
            this.content.listPublicWebsiteLinks,
            { locale },
            context,
          )
        ).paths[source.key];
      const target = pageTarget(current);

      if (!target) {
        return undefined;
      }

      const result = await requestGrpcReadData(
        this.content.getPublicWebsitePage,
        { ...target, locale },
        context,
      );

      if (
        !result.page ||
        result.id !== source.key ||
        result.locale !== locale
      ) {
        return undefined;
      }

      return {
        ...source,
        title: result.page.title,
        path: result.path || '/',
        chunks: pageChunks(result.page),
      };
    }

    const detail = await requestGrpcReadData(
      this.catalog.getPublicTour,
      { slug: source.key, locale: source.locale },
      context,
    );

    if (!detail.page || !detail.publicPath || detail.slug !== source.key) {
      return undefined;
    }

    const {
      cardTitle = [],
      cardProperties = [],
      durationDays,
      durationNights,
    } = detail.page;
    const vi = source.locale === 'vi';
    const duration = [
      durationDays != null && `${durationDays} ${vi ? 'ngày' : 'days'}`,
      durationNights != null && `${durationNights} ${vi ? 'đêm' : 'nights'}`,
    ]
      .filter(Boolean)
      .join(' ');
    const facts = [
      cardTitle.join(' '),
      duration,
      ...(detail.page.meeting?.address ?? []),
      ...cardProperties.map(({ label, detail }) =>
        [label, detail].filter(Boolean).join(' '),
      ),
    ]
      .filter(Boolean)
      .join(' | ');

    return {
      ...source,
      facts: redact(facts).slice(0, 550),
      excluded: chunks(detail.page.excluded.flatMap((column) => column.items)),
      title: detail.page.title,
      path: detail.publicPath,
      chunks: tourChunks(detail.page),
    };
  }

  async retrieve({ query, slug }: Record<string, unknown>, turn: Turn) {
    if (
      typeof query !== 'string' ||
      !query.trim() ||
      query.length > 400 ||
      (slug != null && (typeof slug !== 'string' || slug.length > 150)) ||
      turn.excerpts >= 4
    ) {
      throw new InvalidArguments('Invalid retrieval');
    }

    const selected = /this (?:tour|trip)|(?:chuyến|tour|hành trình) này/i.test(
      turn.request.message,
    )
      ? turn.request.selection?.slug
      : undefined;
    const matches = await this.matches(
      { locale: turn.request.locale, query },
      turn.budget,
      4 - turn.excerpts,
      selected ?? (slug || undefined),
    );

    if (!matches.length) {
      throw new Error('No verified source');
    }

    for (const { title, path } of matches) {
      if (path && !turn.reply.sources.some((link) => link.path === path)) {
        turn.reply.sources.push({ title, path });
      }
    }

    turn.excerpts += matches.length;

    return matches.map(({ title, excerpt, kind, facts }) => ({
      title: kind === 'manual' ? 'Travel information' : redact(title),
      facts,
      excerpt,
    }));
  }

  async preview(input: KnowledgeQuery, context: GrpcCallContext) {
    try {
      const items = await this.matches(
        input,
        { context, remaining: Infinity },
        4,
      );

      return { items };
    } catch {
      throw new ServiceUnavailableException('Retrieval unavailable');
    }
  }

  private async matches(
    { locale, query }: KnowledgeQuery,
    budget: TurnBudget,
    limit: number,
    slug?: string,
  ) {
    const model = this.provider.embeddingModel;
    const text = redact(query).normalize('NFC').trim().replace(/\s+/gu, ' ');
    const load = async () => {
      const [vector] = await this.cache.read(
        'embedding',
        [model, text],
        budget.metrics,
        () => this.provider.embed([text], budget),
      );

      return this.repository.search(locale, slug, text, model, vector);
    };
    const matches = this.cache.available
      ? await this.cache.read(
          'matches',
          [model, text, locale, slug, await this.repository.revision(locale)],
          budget.metrics,
          load,
        )
      : await load();

    const checked = new Map<string, VerifiedDocument | undefined>();
    const results: (KnowledgeMatch & { facts?: string })[] = [];

    for (const item of matches) {
      const key = item.kind + ':' + item.key;

      if (!checked.has(key)) {
        checked.set(key, await this.read(item, budget.context));
      }

      const doc = checked.get(key);

      if (!doc?.chunks.includes(item.content)) {
        continue;
      }

      const excluded = doc.excluded?.includes(item.content);
      const prefix = locale === 'vi' ? 'Không bao gồm: ' : 'Excluded: ';

      results.push({
        kind: doc.kind,
        facts: results.some((result) => result.path === doc.path)
          ? undefined
          : doc.facts,
        title: doc.title,
        path: doc.path,
        excerpt: excluded ? prefix + item.content : item.content,
        similarity: item.similarity,
      });

      if (results.length === limit) {
        break;
      }
    }

    return results;
  }
}

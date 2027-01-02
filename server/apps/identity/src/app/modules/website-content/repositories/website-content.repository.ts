import { PageKnowledgeRepository } from '@identity/website-content/repositories/page-knowledge.repository';
import { CONTENT_LOCALES } from '@common/constants/website-content.constants';
import { randomUUID } from 'node:crypto';

import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { type Model } from 'mongoose';

import type {
  ContentData,
  ContentDetail,
  ContentLocale as Locale,
  ContentListParams,
} from '@common/interfaces/website-content/website-content';
import {
  websiteContentCreateModel,
  websiteContentModel,
} from '@common/schemas/website-content.schema';
import {
  IDEMPOTENCY_CONFLICT,
  IDEMPOTENCY_IN_PROGRESS,
} from '@common/utils/create-idempotency.util';
import { isMongoDuplicateKeyError } from '@common/utils/error.util';

import {
  AuditOutboxService,
  auditMutation,
  type AuditContext,
  type AuditMutation,
} from '@identity/audit-outbox/services/audit-outbox.service';
import { websiteContentSeed } from '@identity/website-content/data/website-content.seed';
import { pageReservationKey } from '@identity/website-content/domain/page-path';
import {
  summaryFields,
  summaryFilter,
  summarySortValue,
} from '@identity/website-content/repositories/website-content.expression';

export type Translation = {
  version: number;
  publishedVersion: number | null;
  draft: ContentData | null;
  published: ContentData | null;
};

export type Page = {
  _id: string;
  key: string;
  kind: 'builtin' | 'page';
  path: string;
  ownerId: string | null;
  archived: boolean;
  revision: number;
  reservations: string[];
  translations: Partial<Record<Locale, Translation>>;
  updatedAt: Date;
};

type SummaryTranslation = Pick<Translation, 'version' | 'publishedVersion'> & {
  draft: Pick<ContentData, 'title' | 'slug'> | null;
  published: Pick<ContentData, 'slug'> | null;
};

export type PageSummary = Omit<
  Page,
  'translations' | 'reservations' | 'revision'
> & {
  translations: Partial<Record<Locale, SummaryTranslation>>;
};

export type PageLink = Pick<Page, '_id' | 'key' | 'kind' | 'path'> & {
  translations: Partial<
    Record<
      Locale,
      {
        draft?: Pick<ContentData, 'slug'> | null;
        published: Pick<ContentData, 'slug'> | null;
      }
    >
  >;
};

type CreateClaim = {
  _id: string;
  fingerprint: string;
  token: string;
  leaseUntil: Date;
  expiresAt: Date;
  response?: ContentDetail;
};

type CreateScope = Pick<CreateClaim, '_id' | 'fingerprint'>;

const createLeaseMs = 30_000;
const createResultLifetimeMs = 24 * 60 * 60 * 1_000;

@Injectable()
export class WebsiteContentRepository {
  constructor(
    private readonly audit: AuditOutboxService,
    private readonly knowledge: PageKnowledgeRepository,
    @InjectModel(websiteContentModel.name) private readonly pages: Model<Page>,
    @InjectModel(websiteContentCreateModel.name)
    private readonly creates: Model<CreateClaim>,
  ) {}

  async initialize() {
    await this.pages.createIndexes();
    await this.creates.createIndexes();

    for (const seed of websiteContentSeed) {
      await this.pages.updateOne(
        { _id: seed.key },
        {
          $setOnInsert: {
            createdAt: new Date(),
            updatedAt: new Date(),
            key: seed.key,
            kind: 'builtin',
            path: seed.path,
            ownerId: null,
            archived: false,
            revision: 0,
            reservations: [],
            translations: {
              vi: {
                version: 1,
                publishedVersion: 1,
                draft: seed.vi,
                published: seed.vi,
              },
              en: {
                version: 1,
                publishedVersion: 1,
                draft: seed.en,
                published: seed.en,
              },
            },
          },
        },
        { upsert: true, timestamps: false },
      );
    }
  }

  async create(
    page: Partial<Page>,
    toResult: (page: Page) => Promise<ContentDetail>,
    context: AuditContext,
    scope?: CreateScope,
  ) {
    const claim = scope ? await this.claimCreate(scope) : undefined;

    if (claim?.response) {
      return claim.response;
    }

    const filter = claim && { _id: claim._id, token: claim.token };

    try {
      return await this.audit.transact(context, async (session) => {
        const created = await new this.pages(page).save({ session });
        const response = await toResult(created.toObject());

        if (filter) {
          const result = await this.creates.updateOne(
            filter,
            {
              $set: {
                response,
                expiresAt: new Date(Date.now() + createResultLifetimeMs),
              },
            },
            { session },
          );

          if (!result.matchedCount) {
            throw new ConflictException(IDEMPOTENCY_IN_PROGRESS);
          }
        }

        return {
          value: response,
          event: auditMutation('page.create', {
            type: 'page',
            id: created._id,
          }),
        };
      });
    } catch (error) {
      if (filter) {
        await this.creates
          .deleteOne({ ...filter, response: { $exists: false } })
          .catch(() => undefined);
      }

      throw error;
    }
  }

  private async claimCreate(scope: CreateScope): Promise<CreateClaim> {
    const token = randomUUID();

    while (true) {
      const now = new Date();
      const existing = await this.creates.findById(scope._id).lean().exec();

      if (existing && existing.expiresAt > now) {
        if (existing.fingerprint !== scope.fingerprint) {
          throw new ConflictException(IDEMPOTENCY_CONFLICT);
        }
        if (existing.response) {
          return existing;
        }
        if (existing.leaseUntil > now) {
          throw new ConflictException(IDEMPOTENCY_IN_PROGRESS);
        }
      }

      const leaseUntil = new Date(now.getTime() + createLeaseMs);
      const expiresAt = new Date(now.getTime() + createResultLifetimeMs);

      try {
        await this.creates.updateOne(
          {
            _id: scope._id,
            $or: [
              { expiresAt: { $lte: now } },
              {
                fingerprint: scope.fingerprint,
                leaseUntil: { $lte: now },
                response: { $exists: false },
              },
            ],
          },
          {
            $set: {
              fingerprint: scope.fingerprint,
              token,
              leaseUntil,
              expiresAt,
            },
            $unset: { response: '' },
          },
          { upsert: true },
        );

        return { ...scope, token, leaseUntil, expiresAt };
      } catch (error) {
        if (!isMongoDuplicateKeyError(error)) {
          throw error;
        }
      }
    }
  }

  get(id: string) {
    return this.pages.findById(id).lean().exec() as Promise<Page | null>;
  }

  update(context: AuditContext, page: Page, event: AuditMutation) {
    return this.audit.transact(context, async (session) => {
      const value = await this.pages
        .findOneAndUpdate(
          { _id: page._id, revision: page.revision },
          {
            $set: {
              translations: page.translations,
              reservations: page.reservations,
              archived: page.archived,
              ownerId: page.ownerId,
            },
            $inc: { revision: 1 },
          },
          { returnDocument: 'after', session },
        )
        .lean<Page>()
        .exec();

      if (
        value &&
        ['page.publish', 'page.unpublish', 'page.archive'].includes(
          event.action,
        )
      ) {
        const language = event.changes.details?.fields.find(
          (field) => field.name === 'locale',
        )?.after;

        for (const locale of CONTENT_LOCALES) {
          if (event.action === 'page.archive' || language === locale) {
            await this.knowledge.enqueue(
              session,
              {
                kind: 'page',
                key: value._id,
                version: value.revision,
                locale,
                removed: !value.translations[locale]?.published,
              },
              context.processId,
            );
          }
        }
      }

      return { value, event: value ? event : undefined };
    });
  }

  findPublic(kind: 'builtin' | 'page', key: string, locale: Locale) {
    return kind === 'builtin'
      ? (this.pages
          .findOne({ kind, key, archived: false })
          .lean()
          .exec() as Promise<Page | null>)
      : (this.pages
          .findOne({
            kind,
            reservations: pageReservationKey(locale, key),
            archived: false,
          })
          .lean()
          .exec() as Promise<Page | null>);
  }

  async listSummaries(input: ContentListParams) {
    const filter = summaryFilter(input);

    if (
      input.search?.trim() ||
      input.sortBy === 'ownerName' ||
      input.sortBy === 'path'
    ) {
      const items = await this.pages
        .find(filter)
        .select(summaryFields)
        .lean<PageSummary[]>()
        .exec();

      return { items, total: undefined };
    }

    const direction = input.sortOrder === 'desc' ? -1 : 1;
    const [result] = await this.pages
      .aggregate<{ items: PageSummary[]; total: number }>([
        { $match: filter },
        { $project: { ...summaryFields, sortValue: summarySortValue(input) } },
        {
          $facet: {
            items: [
              { $sort: { sortValue: direction, _id: direction } },
              { $skip: (input.page - 1) * input.limit },
              { $limit: input.limit },
              { $unset: 'sortValue' },
            ],
            count: [{ $count: 'total' }],
          },
        },
        {
          $project: {
            items: 1,
            total: { $ifNull: [{ $first: '$count.total' }, 0] },
          },
        },
      ])
      .collation({ locale: 'vi' })
      .exec();

    return result ?? { items: [], total: 0 };
  }

  listPublicLinks(locale: Locale) {
    return this.pages
      .find({
        archived: false,
        [`translations.${locale}.published`]: { $ne: null },
      })
      .select(`_id key kind path translations.${locale}.published.slug`)
      .lean<PageLink[]>()
      .exec();
  }
}

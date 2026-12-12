import { randomUUID } from 'node:crypto';

import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { type Model } from 'mongoose';

import type {
  ContentData,
  ContentDetail,
  ContentLocale,
} from '@common/interfaces/website-content';
import {
  IDEMPOTENCY_CONFLICT,
  IDEMPOTENCY_IN_PROGRESS,
} from '@common/utils/create-idempotency.util';
import { isMongoDuplicateKeyError } from '@common/utils/error.util';

import { websiteContentSeed } from '@identity/website-content/website-content-seed';
import {
  websiteContentCreateModel,
  websiteContentModel,
} from '@identity/website-content/website-content.schema';

type Locale = ContentLocale;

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
    scope?: CreateScope,
  ) {
    if (!scope) {
      const created = await this.pages.create(page);

      return toResult(created.toObject());
    }

    const claim = await this.claimCreate(scope);

    if (claim.response) {
      return claim.response;
    }

    const filter = { _id: scope._id, token: claim.token };

    try {
      return await this.pages.db.transaction(async (session) => {
        const created = await new this.pages(page).save({ session });
        const response = await toResult(created.toObject());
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

        return response;
      });
    } catch (error) {
      await this.creates
        .deleteOne({ ...filter, response: { $exists: false } })
        .catch(() => undefined);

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

  update(id: string, revision: number, page: Page) {
    return this.pages
      .findOneAndUpdate(
        { _id: id, revision },
        {
          $set: {
            translations: page.translations,
            reservations: page.reservations,
            archived: page.archived,
            ownerId: page.ownerId,
          },
          $inc: { revision: 1 },
        },
        { returnDocument: 'after' },
      )
      .lean()
      .exec() as Promise<Page | null>;
  }

  findPublic(kind: 'builtin' | 'page', key: string, locale: Locale) {
    return kind === 'builtin'
      ? (this.pages
          .findOne({ kind, key, archived: false })
          .lean()
          .exec() as Promise<Page | null>)
      : (this.pages
          .findOne({ kind, reservations: `${locale}:${key}`, archived: false })
          .lean()
          .exec() as Promise<Page | null>);
  }

  list(archived?: boolean) {
    return this.pages
      .find(archived === undefined ? {} : { archived })
      .select('_id key kind path ownerId archived translations updatedAt')
      .lean()
      .exec() as Promise<Page[]>;
  }
}

import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { type Model } from 'mongoose';

import type {
  ContentData,
  ContentLocale,
} from '@common/interfaces/website-content';

import { websiteContentSeed } from './website-content-seed';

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

@Injectable()
export class WebsiteContentRepository {
  constructor(
    @InjectModel('WebsiteContent') private readonly pages: Model<Page>,
  ) {}

  async initialize() {
    await this.pages.createIndexes();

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

  async create(page: Partial<Page>) {
    const created = await this.pages.create(page);

    return created.toObject() as Page;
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

import { isDeepStrictEqual } from 'node:util';
import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { isUUID } from 'class-validator';

import { CONTENT_LOCALES } from '@common/constants/website-content.constants';
import type {
  ContentData,
  ContentDetail,
  ContentListParams,
  ContentSummary,
  ContentLocale as Locale,
  PublicContent,
} from '@common/interfaces/website-content/website-content';
import { fingerprintCreateInput } from '@common/utils/create-idempotency.util';
import { isMongoDuplicateKeyError } from '@common/utils/error.util';

import {
  auditMutation,
  type AuditContext,
  type AuditMutation,
} from '@identity/audit-outbox/services/audit-outbox.service';
import { ManagedAccountService } from '@identity/user/services/managed-account.service';
import {
  mapPageSummary,
  pagePath,
} from '@identity/website-content/mappers/website-content.mapper';
import {
  WebsiteContentRepository,
  type Page,
  type Translation,
} from '@identity/website-content/repositories/website-content.repository';
import { listWebsiteContent } from '@identity/website-content/website-content-list';

const requiredBlocks: Record<string, string> = {
  home: 'featured-retreats',
  experiences: 'experience-cards',
  contact: 'contact-form',
  terms: 'legal-contact',
  privacy: 'legal-contact',
};

const emptyTranslation = (): Translation => ({
  version: 0,
  publishedVersion: null,
  draft: null,
  published: null,
});

const slugify = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

@Injectable()
export class WebsiteContentService implements OnModuleInit {
  constructor(
    private readonly pages: WebsiteContentRepository,
    private readonly accounts: ManagedAccountService,
  ) {}

  async onModuleInit() {
    await this.pages.initialize();
  }

  private async ownerNames(ids: string[]) {
    const owners = ids.length ? await this.accounts.listActiveStaff(ids) : [];

    return new Map(owners.map((owner) => [owner.userId, owner.name]));
  }

  private async detail(page: Page, locale: Locale): Promise<ContentDetail> {
    const translation = page.translations[locale] ?? emptyTranslation();
    const names = await this.ownerNames(page.ownerId ? [page.ownerId] : []);

    return {
      summary: mapPageSummary(page, locale, names),
      locale,
      version: translation.version,
      page: translation.draft,
    };
  }

  private async get(id: string) {
    const page = await this.pages.get(id);

    if (!page) {
      throw new NotFoundException('Page not found');
    }

    return page;
  }

  private async mutate(
    input: AuditContext & { id: string },
    action: (page: Page) => AuditMutation | undefined,
  ) {
    for (let attempt = 0; attempt < 10; attempt++) {
      const page = await this.get(input.id);
      const event = action(page);

      if (!event) {
        return page;
      }

      try {
        const updated = await this.pages.update(input, page, event);

        if (updated) {
          return updated;
        }
      } catch (error) {
        if (isMongoDuplicateKeyError(error)) {
          throw new ConflictException('Slug is already reserved');
        }

        throw error;
      }
    }

    throw new ConflictException('Page was changed concurrently');
  }

  async owners() {
    const owners = await this.accounts.listActiveStaff();

    return owners.map(({ userId, name }) => ({ id: userId, name }));
  }

  async create(
    input: AuditContext & {
      title: string;
      idempotencyKey?: string;
    },
  ) {
    const title = input.title?.trim();
    const { actorUserId, idempotencyKey } = input;

    if (!title) {
      throw new BadRequestException('Title is required');
    }
    if (
      idempotencyKey !== undefined &&
      (!isUUID(idempotencyKey, '4') || !actorUserId?.trim())
    ) {
      throw new BadRequestException('Invalid create idempotency scope');
    }

    const id = randomUUID();
    const page: Partial<Page> = {
      _id: id,
      key: id,
      kind: 'page',
      path: '',
      ownerId: null,
      archived: false,
      revision: 0,
      reservations: [],
      translations: {
        vi: {
          version: 1,
          publishedVersion: null,
          draft: { title, slug: slugify(title), description: '', blocks: [] },
          published: null,
        },
      },
    };
    const scope = idempotencyKey && {
      _id: fingerprintCreateInput({
        operation: 'website-content.create',
        actorUserId,
        key: idempotencyKey.toLowerCase(),
      }),
      fingerprint: fingerprintCreateInput({ title }),
    };

    return this.pages.create(
      page,
      (created) => this.detail(created, 'vi'),
      input,
      scope || undefined,
    );
  }

  async getDetail(input: { id: string; locale: Locale }) {
    const { locale } = input;

    return this.detail(await this.get(input.id), locale);
  }

  async write(
    input: AuditContext & {
      id: string;
      locale: Locale;
      version: number;
      page: ContentData;
      publish: boolean;
    },
  ) {
    const { locale } = input;

    if (
      !input.page ||
      typeof input.page.title !== 'string' ||
      typeof input.page.slug !== 'string' ||
      !Array.isArray(input.page.blocks)
    ) {
      throw new BadRequestException('Invalid page');
    }

    const updated = await this.mutate(input, (page) => {
      if (page.archived) {
        throw new BadRequestException('Page is archived');
      }

      const translation = page.translations[locale] ?? emptyTranslation();

      if (translation.version !== input.version) {
        throw new ConflictException('Page version conflict');
      }

      const required = requiredBlocks[page.key];

      if (
        input.publish &&
        page.kind === 'builtin' &&
        required &&
        !input.page.blocks.some(
          (block) => block.type === required && !block.hidden,
        )
      ) {
        throw new BadRequestException('Required block must remain visible');
      }

      if (input.publish && page.kind === 'page') {
        const slug = input.page.slug;

        if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
          throw new BadRequestException('Invalid slug');
        }

        const reservation = `${locale}:${slug}`;

        if (!page.reservations.includes(reservation)) {
          page.reservations.push(reservation);
        }
      }

      if (
        (!input.publish ||
          translation.publishedVersion === translation.version) &&
        isDeepStrictEqual(translation.draft, input.page)
      ) {
        return undefined;
      }

      translation.version++;
      translation.draft = input.page;

      if (input.publish) {
        translation.published = input.page;
        translation.publishedVersion = translation.version;
      }

      page.translations[locale] = translation;

      return auditMutation(
        input.publish ? 'page.publish' : 'page.draft',
        { type: 'page', id: page._id },
        [
          { name: 'locale', after: locale },
          { name: 'version', after: String(translation.version) },
        ],
      );
    });

    return this.detail(updated, locale);
  }

  async unpublish(input: AuditContext & { id: string; locale: Locale }) {
    const { locale } = input;
    await this.mutate(input, (page) => {
      if (page.kind === 'builtin' || page.archived) {
        throw new BadRequestException('Page cannot be unpublished');
      }

      const translation = page.translations[locale];

      if (!translation?.published) {
        return undefined;
      }

      translation.published = null;
      translation.publishedVersion = null;

      return auditMutation('page.unpublish', { type: 'page', id: page._id }, [
        { name: 'locale', after: locale },
      ]);
    });

    return { ok: true };
  }

  async archive(input: AuditContext & { id: string; archived: boolean }) {
    await this.mutate(input, (page) => {
      if (page.kind === 'builtin') {
        throw new BadRequestException('Built-in pages cannot be archived');
      }

      if (page.archived === input.archived) {
        return undefined;
      }

      page.archived = input.archived;

      if (input.archived) {
        for (const locale of CONTENT_LOCALES) {
          const translation = page.translations[locale];

          if (translation) {
            translation.published = null;
            translation.publishedVersion = null;
          }
        }
      }

      return auditMutation(input.archived ? 'page.archive' : 'page.restore', {
        type: 'page',
        id: page._id,
      });
    });

    return { ok: true };
  }

  async owner(input: AuditContext & { id: string; ownerId: string | null }) {
    if (input.ownerId) {
      const [owner] = await this.accounts.listActiveStaff(input.ownerId);

      if (!owner) {
        throw new BadRequestException('Owner must be an active internal user');
      }
    }

    await this.mutate(input, (page) => {
      if (page.archived) {
        throw new BadRequestException('Page is archived');
      }

      const previous = page.ownerId;

      if (previous === input.ownerId) {
        return undefined;
      }

      page.ownerId = input.ownerId;

      return auditMutation('page.owner', { type: 'page', id: page._id }, [
        {
          name: 'ownerId',
          before: previous ?? undefined,
          after: page.ownerId ?? undefined,
        },
      ]);
    });

    return { ok: true };
  }

  async publicPage(input: {
    key: string;
    locale: Locale;
    kind: 'builtin' | 'page';
  }): Promise<PublicContent> {
    const { locale } = input;

    const page = await this.pages.findPublic(input.kind, input.key, locale);
    const translation = page?.translations[locale];

    if (!page || !translation?.published) {
      throw new NotFoundException('Page not found');
    }

    const localizedPaths: Partial<Record<Locale, string>> = {};

    for (const value of CONTENT_LOCALES) {
      if (page.translations[value]?.published) {
        localizedPaths[value] = pagePath(page, value);
      }
    }

    return {
      id: page._id,
      key: page.key,
      locale,
      page: translation.published,
      path: pagePath(page, locale),
      localizedPaths,
      redirect:
        page.kind === 'page' && translation.published.slug !== input.key,
    };
  }

  async links(input: { locale: Locale }) {
    const { locale } = input;

    const pages = await this.pages.listPublicLinks(locale);

    return Object.fromEntries(
      pages.map((page) => [
        page._id,
        pagePath(page, locale) || (page.key === 'home' ? '/' : ''),
      ]),
    );
  }

  async list(input: ContentListParams) {
    const { items: pages, total } = await this.pages.listSummaries(input);
    const summaries = pages.map((page) => mapPageSummary(page, input.locale));
    const sortByOwner = input.sortBy === 'ownerName';

    if (sortByOwner) {
      await this.attachOwnerNames(summaries);
    }

    const result =
      total === undefined
        ? listWebsiteContent(summaries, input)
        : { items: summaries, total };

    if (!sortByOwner) {
      await this.attachOwnerNames(result.items);
    }

    return result;
  }

  private async attachOwnerNames(items: ContentSummary[]) {
    const ids = [
      ...new Set(items.flatMap(({ ownerId }) => (ownerId ? [ownerId] : []))),
    ];
    const names = await this.ownerNames(ids);

    for (const item of items) {
      item.ownerName = item.ownerId ? (names.get(item.ownerId) ?? null) : null;
    }
  }
}

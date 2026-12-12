import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { isUUID } from 'class-validator';

import type {
  ContentData,
  ContentDetail,
  ContentListParams,
  ContentLocale,
  ContentSummary,
  PublicContent,
} from '@common/interfaces/website-content';
import { fingerprintCreateInput } from '@common/utils/create-idempotency.util';
import { isMongoDuplicateKeyError } from '@common/utils/error.util';
import { ManagedAccountService } from '@identity/user/services/managed-account.service';

import {
  WebsiteContentRepository,
  type Page,
  type Translation,
} from '@identity/website-content/website-content.repository';

type Locale = ContentLocale;

const locales: Locale[] = ['vi', 'en'];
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

const normalizeSearch = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replaceAll('\u0111', 'd');

@Injectable()
export class WebsiteContentService implements OnModuleInit {
  constructor(
    private readonly pages: WebsiteContentRepository,
    private readonly accounts: ManagedAccountService,
  ) {}

  async onModuleInit() {
    await this.pages.initialize();
  }

  private path(page: Page, locale: Locale, published = true): string {
    if (page.kind === 'builtin') {
      return page.path;
    }

    const translation = page.translations[locale];
    const slug = (published ? translation?.published : translation?.draft)
      ?.slug;

    return slug ? `/pages/${slug}` : '';
  }

  private async ownerNames() {
    const owners = await this.accounts.listInquiryOwners();

    return new Map(owners.map((owner) => [owner.userId, owner.name]));
  }

  private summary(
    page: Page,
    locale: Locale,
    names: Map<string, string>,
  ): ContentSummary {
    const selected = page.translations[locale];
    const fallback = page.translations.vi;

    return {
      id: page._id,
      key: page.key,
      kind: page.kind,
      title: selected?.draft?.title || fallback?.draft?.title || '',
      path:
        this.path(page, locale) ||
        this.path(page, locale, false) ||
        this.path(page, 'vi') ||
        this.path(page, 'vi', false) ||
        (page.key === 'home' ? '/' : ''),
      ownerId: page.ownerId ?? null,
      ownerName: page.ownerId ? (names.get(page.ownerId) ?? null) : null,
      archived: page.archived,
      locales: locales.map((value) => ({
        locale: value,
        version: page.translations[value]?.version ?? 0,
        publishedVersion: page.translations[value]?.publishedVersion ?? null,
      })),
      updatedAt: page.updatedAt.toISOString(),
    };
  }

  private async detail(page: Page, locale: Locale): Promise<ContentDetail> {
    const translation = page.translations[locale] ?? emptyTranslation();
    const names = page.ownerId
      ? await this.ownerNames()
      : new Map<string, string>();

    return {
      summary: this.summary(page, locale, names),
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

  private async mutate(id: string, action: (page: Page) => void) {
    for (let attempt = 0; attempt < 10; attempt++) {
      const page = await this.get(id);
      const revision = page.revision;
      action(page);

      try {
        const updated = await this.pages.update(id, revision, page);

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
    const owners = await this.accounts.listInquiryOwners();

    return owners.map(({ userId, name }) => ({ id: userId, name }));
  }

  async create(input: {
    title: string;
    actorUserId?: string;
    idempotencyKey?: string;
  }) {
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
      scope || undefined,
    );
  }

  async getDetail(input: { id: string; locale: Locale }) {
    const locale = this.requireLocale(input.locale);

    return this.detail(await this.get(input.id), locale);
  }

  async write(input: {
    id: string;
    locale: Locale;
    version: number;
    page: ContentData;
    publish: boolean;
  }) {
    const locale = this.requireLocale(input.locale);

    if (
      !input.page ||
      typeof input.page.title !== 'string' ||
      typeof input.page.slug !== 'string' ||
      !Array.isArray(input.page.blocks)
    ) {
      throw new BadRequestException('Invalid page');
    }

    const updated = await this.mutate(input.id, (page) => {
      if (page.archived) {
        throw new BadRequestException('Page is archived');
      }

      const translation = page.translations[locale] ?? emptyTranslation();

      if (translation.version !== input.version) {
        throw new ConflictException('Page version conflict');
      }

      const requiredBlocks: Record<string, string> = {
        home: 'featured-retreats',
        experiences: 'experience-cards',
        contact: 'contact-form',
        terms: 'legal-contact',
        privacy: 'legal-contact',
      };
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

      translation.version++;
      translation.draft = input.page;

      if (input.publish) {
        translation.published = input.page;
        translation.publishedVersion = translation.version;
      }

      page.translations[locale] = translation;
    });

    return this.detail(updated, locale);
  }

  async unpublish(input: { id: string; locale: Locale }) {
    const locale = this.requireLocale(input.locale);
    await this.mutate(input.id, (page) => {
      if (page.kind === 'builtin' || page.archived) {
        throw new BadRequestException('Page cannot be unpublished');
      }

      const translation = page.translations[locale];

      if (translation) {
        translation.published = null;
        translation.publishedVersion = null;
      }
    });

    return { ok: true };
  }

  async archive(input: { id: string; archived: boolean }) {
    await this.mutate(input.id, (page) => {
      if (page.kind === 'builtin') {
        throw new BadRequestException('Built-in pages cannot be archived');
      }

      page.archived = input.archived;

      if (input.archived) {
        for (const locale of locales) {
          const translation = page.translations[locale];

          if (translation) {
            translation.published = null;
            translation.publishedVersion = null;
          }
        }
      }
    });

    return { ok: true };
  }

  async owner(input: { id: string; ownerId: string | null }) {
    if (
      input.ownerId &&
      !(await this.accounts.listInquiryOwners()).some(
        (user) => user.userId === input.ownerId,
      )
    ) {
      throw new BadRequestException('Owner must be an active internal user');
    }

    await this.mutate(input.id, (page) => {
      if (page.archived) {
        throw new BadRequestException('Page is archived');
      }

      page.ownerId = input.ownerId;
    });

    return { ok: true };
  }

  async publicPage(input: {
    key: string;
    locale: Locale;
    kind: 'builtin' | 'page';
  }): Promise<PublicContent> {
    const locale = this.requireLocale(input.locale);

    const page = await this.pages.findPublic(input.kind, input.key, locale);
    const translation = page?.translations[locale];

    if (!page || !translation?.published) {
      throw new NotFoundException('Page not found');
    }

    const localizedPaths: Partial<Record<Locale, string>> = {};

    for (const value of locales) {
      if (page.translations[value]?.published) {
        localizedPaths[value] = this.path(page, value);
      }
    }

    return {
      id: page._id,
      key: page.key,
      locale,
      page: translation.published,
      path: this.path(page, locale),
      localizedPaths,
      redirect:
        page.kind === 'page' && translation.published.slug !== input.key,
    };
  }

  async links(input: { locale: Locale }) {
    const locale = this.requireLocale(input.locale);

    const pages = await this.pages.list(false);

    return Object.fromEntries(
      pages
        .filter((page) => page.translations[locale]?.published)
        .map((page) => [
          page._id,
          this.path(page, locale) || (page.key === 'home' ? '/' : ''),
        ]),
    );
  }

  async list(input: ContentListParams) {
    const locale = this.requireLocale(input.locale);

    const pages = await this.pages.list(
      input.includeDeleted ? undefined : (input.archived ?? false),
    );
    const names = await this.ownerNames();
    const search = input.search?.trim()
      ? normalizeSearch(input.search.trim())
      : undefined;
    let items = pages.map((page) => this.summary(page, locale, names));
    items = items.filter((item) => {
      const matchesStatus = (statuses: string[] | undefined, value: Locale) => {
        if (!statuses?.length) {
          return true;
        }

        const translation = item.locales.find(
          (entry) => entry.locale === value,
        );
        const status =
          translation?.publishedVersion != null
            ? 'published'
            : translation?.version
              ? 'draft'
              : 'missing';

        return statuses.includes(status);
      };

      return (
        (!search ||
          normalizeSearch(item.title).includes(search) ||
          normalizeSearch(item.path).includes(search)) &&
        (!input.ownerId ||
          (Array.isArray(input.ownerId) && input.ownerId.length === 0) ||
          (Array.isArray(input.ownerId) ? input.ownerId : [input.ownerId]).some(
            (owner) =>
              owner === 'unassigned' ? !item.ownerId : item.ownerId === owner,
          )) &&
        matchesStatus(input.viStatus, 'vi') &&
        matchesStatus(input.enStatus, 'en')
      );
    });
    const sortBy = input.sortBy ?? 'title';
    items.sort((a, b) => {
      const sortValue = (item: typeof a) => {
        if (sortBy === 'vi' || sortBy === 'en') {
          const translation = item.locales.find(
            (entry) => entry.locale === sortBy,
          );

          return translation?.publishedVersion != null
            ? 'published'
            : translation?.version
              ? 'draft'
              : 'missing';
        }

        return sortBy === 'path'
          ? item.path
          : sortBy === 'ownerName'
            ? (item.ownerName ?? '')
            : item.title;
      };

      return (
        (sortValue(a).localeCompare(sortValue(b), 'vi') ||
          a.id.localeCompare(b.id)) * (input.sortOrder === 'desc' ? -1 : 1)
      );
    });
    const total = items.length;
    const limit = Math.max(1, input.limit ?? 20);
    const pageNumber = Math.max(1, input.page || 1);

    return {
      items: items.slice((pageNumber - 1) * limit, pageNumber * limit),
      total,
    };
  }

  private requireLocale(locale: Locale): Locale {
    if (!locales.includes(locale)) {
      throw new BadRequestException('Invalid locale');
    }

    return locale;
  }
}

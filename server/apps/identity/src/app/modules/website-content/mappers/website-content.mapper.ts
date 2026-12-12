import { CONTENT_LOCALES } from '@common/constants/website-content.constants';
import type {
  ContentLocale as Locale,
  ContentSummary,
} from '@common/interfaces/website-content/website-content';

import type {
  PageSummary,
  PageLink,
} from '@identity/website-content/repositories/website-content.repository';

export function pagePath(
  page: PageLink,
  locale: Locale,
  published = true,
): string {
  if (page.kind === 'builtin') {
    return page.path;
  }

  const translation = page.translations[locale];
  const slug = (published ? translation?.published : translation?.draft)?.slug;

  return slug ? `/pages/${slug}` : '';
}

export function mapPageSummary(
  page: PageSummary,
  locale: Locale,
  names?: Map<string, string>,
): ContentSummary {
  const selected = page.translations[locale];
  const fallback = page.translations.vi;

  return {
    id: page._id,
    key: page.key,
    kind: page.kind,
    title: selected?.draft?.title || fallback?.draft?.title || '',
    path:
      pagePath(page, locale) ||
      pagePath(page, locale, false) ||
      pagePath(page, 'vi') ||
      pagePath(page, 'vi', false) ||
      (page.key === 'home' ? '/' : ''),
    ownerId: page.ownerId ?? null,
    ownerName: page.ownerId ? (names?.get(page.ownerId) ?? null) : null,
    archived: page.archived,
    locales: CONTENT_LOCALES.map((value) => ({
      locale: value,
      version: page.translations[value]?.version ?? 0,
      publishedVersion: page.translations[value]?.publishedVersion ?? null,
    })),
    updatedAt: page.updatedAt.toISOString(),
  };
}

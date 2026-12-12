import type {
  ContentListParams,
  ContentSummary,
  ContentLocale,
  ContentStatus,
  ContentSortField,
} from '@common/interfaces/website-content/website-content';

const normalizeSearch = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replaceAll('\u0111', 'd');

function statusOf(item: ContentSummary, locale: ContentLocale): ContentStatus {
  const translation = item.locales.find((entry) => entry.locale === locale);

  if (translation?.publishedVersion != null) {
    return 'published';
  }

  return translation?.version ? 'draft' : 'missing';
}

function sortValue(item: ContentSummary, field: ContentSortField) {
  if (field === 'vi' || field === 'en') {
    return statusOf(item, field);
  }

  if (field === 'ownerName') {
    return item.ownerName ?? '';
  }

  return field === 'path' ? item.path : item.title;
}

export function listWebsiteContent(
  summaries: ContentSummary[],
  input: ContentListParams,
) {
  const search = normalizeSearch(input.search?.trim() ?? '');
  const items = summaries.filter(
    (item) =>
      !search ||
      normalizeSearch(item.title).includes(search) ||
      normalizeSearch(item.path).includes(search),
  );
  const field = input.sortBy ?? 'title';
  const direction = input.sortOrder === 'desc' ? -1 : 1;

  items.sort(
    (a, b) =>
      (sortValue(a, field).localeCompare(sortValue(b, field), 'vi') ||
        a.id.localeCompare(b.id)) * direction,
  );

  const limit = Math.max(1, input.limit ?? 20);
  const offset = (Math.max(1, input.page || 1) - 1) * limit;

  return { items: items.slice(offset, offset + limit), total: items.length };
}

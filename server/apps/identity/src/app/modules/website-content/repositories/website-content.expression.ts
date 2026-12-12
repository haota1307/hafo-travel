import type {
  ContentLocale,
  ContentListParams,
} from '@common/interfaces/website-content/website-content';

export const summaryFields = {
  _id: 1,
  key: 1,
  kind: 1,
  path: 1,
  ownerId: 1,
  archived: 1,
  updatedAt: 1,
  'translations.vi.version': 1,
  'translations.vi.publishedVersion': 1,
  'translations.vi.draft.title': 1,
  'translations.vi.draft.slug': 1,
  'translations.vi.published.slug': 1,
  'translations.en.version': 1,
  'translations.en.publishedVersion': 1,
  'translations.en.draft.title': 1,
  'translations.en.draft.slug': 1,
  'translations.en.published.slug': 1,
};

function publicationStatus(locale: ContentLocale) {
  const translation = '$translations.' + locale;

  return {
    $cond: [
      { $ne: [{ $ifNull: [translation + '.publishedVersion', null] }, null] },
      'published',
      { $cond: [translation + '.version', 'draft', 'missing'] },
    ],
  };
}

export function summaryFilter({
  includeDeleted,
  archived,
  ownerIds = [],
  viStatus,
  enStatus,
}: ContentListParams) {
  const owners = ownerIds.flatMap((owner) =>
    owner === 'unassigned' ? [null, ''] : [owner],
  );
  const states = [];

  if (viStatus?.length) {
    states.push({ $in: [publicationStatus('vi'), viStatus] });
  }
  if (enStatus?.length) {
    states.push({ $in: [publicationStatus('en'), enStatus] });
  }

  return {
    ...(!includeDeleted && { archived: archived ?? false }),
    ...(owners.length && { ownerId: { $in: owners } }),
    ...(states.length && { $expr: { $and: states } }),
  };
}

export function summarySortValue({ locale, sortBy }: ContentListParams) {
  if (sortBy === 'vi' || sortBy === 'en') {
    return publicationStatus(sortBy);
  }

  const selected = {
    $ifNull: ['$translations.' + locale + '.draft.title', ''],
  };

  return {
    $cond: [
      { $eq: [selected, ''] },
      { $ifNull: ['$translations.vi.draft.title', ''] },
      selected,
    ],
  };
}

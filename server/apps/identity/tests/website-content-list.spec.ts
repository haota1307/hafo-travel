import {
  mapPageSummary,
  pagePath,
} from '@identity/website-content/mappers/website-content.mapper';
import type { PageSummary } from '@identity/website-content/repositories/website-content.repository';
import { normalizeContentList } from '@identity/website-content/website-content.validation';
import { listWebsiteContent } from '@identity/website-content/website-content-list';

const page: PageSummary = {
  _id: 'page-1',
  key: 'page-1',
  kind: 'page',
  path: '',
  ownerId: 'user-1',
  archived: false,
  updatedAt: new Date(0),
  translations: {
    vi: {
      version: 3,
      publishedVersion: 2,
      draft: { title: 'Đà Lạt', slug: 'da-lat-moi' },
      published: { slug: 'da-lat' },
    },
  },
};

const names = new Map([['user-1', 'An']]);

describe('Website content summaries', () => {
  it('uses the published path with a newer draft and falls back to Vietnamese', () => {
    const summary = mapPageSummary(page, 'en', names);

    expect(summary).toMatchObject({
      title: 'Đà Lạt',
      path: '/pages/da-lat',
      ownerName: 'An',
      locales: [
        { locale: 'vi', version: 3, publishedVersion: 2 },
        { locale: 'en', version: 0, publishedVersion: null },
      ],
    });
    expect(pagePath(page, 'en')).toBe('');
  });

  it('filters by unaccented text before pagination and sorts publication states', () => {
    const summary = mapPageSummary(page, 'vi', names);
    const draft = mapPageSummary(
      {
        ...page,
        _id: 'other',
        translations: {
          vi: {
            version: 1,
            publishedVersion: null,
            draft: { title: 'Hà Nội', slug: 'draft' },
            published: null,
          },
        },
      },
      'vi',
      names,
    );

    expect(
      listWebsiteContent([{ ...summary, id: 'page-2' }, draft, summary], {
        locale: 'vi',
        page: 2,
        limit: 1,
        search: ' da lat ',
      }),
    ).toEqual({ items: [{ ...summary, id: 'page-2' }], total: 2 });
    expect(
      listWebsiteContent([summary, draft], {
        locale: 'vi',
        page: 1,
        limit: 1,
        sortBy: 'vi',
        sortOrder: 'asc',
      }),
    ).toEqual({ items: [draft], total: 2 });
  });
});

describe('Website page list RPC', () => {
  const request = {
    locale: 'vi',
    page: 1,
    limit: 10,
    viStatus: ['draft'],
    enStatus: ['missing'],
    ownerIds: [],
    archived: false,
  };

  it('keeps supported states and applies the default sorting', () => {
    expect(normalizeContentList(request)).toEqual({
      ...request,
      sortBy: 'title',
      sortOrder: 'asc',
    });
  });

  it.each([
    { viStatus: ['invalid'] },
    { enStatus: ['invalid'] },
    { sortBy: 'other' },
    { sortOrder: 'unknown' },
    { locale: 'other' },
    { limit: 101 },
    { page: 0 },
  ])('rejects invalid list filters %j', (filters) => {
    expect(() => normalizeContentList({ ...request, ...filters })).toThrow(
      'Invalid',
    );
  });
});

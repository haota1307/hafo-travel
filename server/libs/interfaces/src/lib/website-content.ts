export type ContentLocale = 'vi' | 'en';

export type ContentKind = 'builtin' | 'page';

export type ContentStatus = 'missing' | 'draft' | 'published';

export type ContentSortField = 'title' | 'path' | 'ownerName' | 'vi' | 'en';

export type ContentBlock = {
  id: string;
  type: string;
  hidden: boolean;
  title: string;
  text: string;
  image: string;
  fields: Record<string, string>;
  items: Record<string, string>[];
  links: { label: string; href: string; pageId: string }[];
};

export type ContentData = {
  title: string;
  slug: string;
  description: string;
  blocks: ContentBlock[];
};

export type ContentSummary = {
  id: string;
  key: string;
  kind: ContentKind;
  title: string;
  path: string;
  ownerId: string | null;
  ownerName: string | null;
  archived: boolean;
  locales: {
    locale: ContentLocale;
    version: number;
    publishedVersion: number | null;
  }[];
  updatedAt: string;
};

export type ContentDetail = {
  summary: ContentSummary;
  locale: ContentLocale;
  version: number;
  page: ContentData | null;
};

export type ContentListParams = {
  locale: ContentLocale;
  page: number;
  limit: number;
  search?: string;
  viStatus?: ContentStatus[];
  enStatus?: ContentStatus[];
  ownerId?: string | string[];
  archived?: boolean;
  includeDeleted?: boolean;
  sortBy?: ContentSortField;
  sortOrder?: 'asc' | 'desc';
};

export type PublicContent = {
  id: string;
  key: string;
  locale: ContentLocale;
  page: ContentData;
  path: string;
  localizedPaths: Partial<Record<ContentLocale, string>>;
  redirect: boolean;
};

export type ContentOwner = { id: string; name: string };

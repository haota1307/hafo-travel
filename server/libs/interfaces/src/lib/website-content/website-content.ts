import type {
  CONTENT_KINDS,
  CONTENT_LOCALES,
  CONTENT_SORT_FIELDS,
  CONTENT_STATUSES,
} from '@common/constants/website-content.constants';

export type ContentLocale = (typeof CONTENT_LOCALES)[number];

export type ContentKind = (typeof CONTENT_KINDS)[number];

export type ContentStatus = (typeof CONTENT_STATUSES)[number];

export type ContentSortField = (typeof CONTENT_SORT_FIELDS)[number];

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
  ownerIds?: string[];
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

import { BadGatewayException } from '@nestjs/common';

import type {
  PublicWebsitePage,
  WebsitePageContent,
  WebsitePageDetail,
  WebsitePageSummary,
} from '../grpc/identity/v1/identity';
import type {
  ContentData,
  ContentDetail,
  ContentKind,
  ContentLocale,
  ContentSummary,
  PublicContent,
} from './website-content';

export function toWebsitePage(page: ContentData): WebsitePageContent {
  return {
    ...page,
    blocks: page.blocks.map((block) => ({
      ...block,
      items: block.items.map((values) => ({ values })),
    })),
  };
}

export function fromWebsitePage(page: WebsitePageContent): ContentData {
  return {
    ...page,
    blocks: page.blocks.map((block) => ({
      ...block,
      items: block.items.map(({ values }) => values),
    })),
  };
}

export function toWebsiteSummary(page: ContentSummary): WebsitePageSummary {
  return {
    ...page,
    ownerId: page.ownerId ?? undefined,
    ownerName: page.ownerName ?? undefined,
    locales: page.locales.map((locale) => ({
      ...locale,
      publishedVersion: locale.publishedVersion ?? undefined,
    })),
  };
}

export function fromWebsiteSummary(page: WebsitePageSummary): ContentSummary {
  return {
    ...page,
    kind: page.kind as ContentKind,
    ownerId: page.ownerId ?? null,
    ownerName: page.ownerName ?? null,
    locales: page.locales.map((locale) => ({
      locale: locale.locale as ContentLocale,
      version: locale.version,
      publishedVersion: locale.publishedVersion ?? null,
    })),
  };
}

export function toWebsiteDetail(detail: ContentDetail): WebsitePageDetail {
  return {
    ...detail,
    summary: toWebsiteSummary(detail.summary),
    page: detail.page ? toWebsitePage(detail.page) : undefined,
  };
}

export function fromWebsiteDetail(detail: WebsitePageDetail): ContentDetail {
  if (!detail.summary) {
    throw new BadGatewayException('Website page summary is missing');
  }

  return {
    ...detail,
    locale: detail.locale as ContentLocale,
    summary: fromWebsiteSummary(detail.summary),
    page: detail.page ? fromWebsitePage(detail.page) : null,
  };
}

export function toPublicWebsitePage(content: PublicContent): PublicWebsitePage {
  return {
    ...content,
    page: toWebsitePage(content.page),
    localizedPaths: { ...content.localizedPaths },
  };
}

export function fromPublicWebsitePage(
  content: PublicWebsitePage,
): PublicContent {
  if (!content.page) {
    throw new BadGatewayException('Public website page is missing');
  }

  return {
    ...content,
    locale: content.locale as ContentLocale,
    page: fromWebsitePage(content.page),
  };
}

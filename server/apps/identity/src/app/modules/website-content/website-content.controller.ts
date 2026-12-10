import { BadRequestException, Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  type ArchiveWebsitePageRequest,
  type CreateWebsitePageRequest,
  type PublicWebsitePageRequest,
  type SetWebsitePageOwnerRequest,
  type WebsiteContentServiceController,
  type WebsiteLocaleRequest,
  type WebsitePageListRequest,
  type WebsitePageTarget,
  type WriteWebsitePageRequest,
  WEBSITE_CONTENT_SERVICE_METHODS,
  WEBSITE_CONTENT_SERVICE_NAME,
} from '@common/interfaces/grpc/identity/v1/identity';
import type {
  ContentLocale,
  ContentSortField,
  ContentStatus,
} from '@common/interfaces/website-content';
import {
  fromWebsitePage,
  toPublicWebsitePage,
  toWebsiteDetail,
  toWebsiteSummary,
} from '@common/interfaces/website-content.transport';

import { WebsiteContentService } from './website-content.service';

@Controller()
export class WebsiteContentController implements WebsiteContentServiceController {
  constructor(private readonly content: WebsiteContentService) {}

  @GrpcMethod(
    WEBSITE_CONTENT_SERVICE_NAME,
    WEBSITE_CONTENT_SERVICE_METHODS.LIST_WEBSITE_PAGES,
  )
  async listWebsitePages(request: WebsitePageListRequest) {
    const result = await this.content.list({
      ...request,
      locale: this.locale(request.locale),
      ownerId: request.ownerIds,
      viStatus: request.viStatus as ContentStatus[],
      enStatus: request.enStatus as ContentStatus[],
      sortBy: request.sortBy as ContentSortField | undefined,
      sortOrder: request.sortOrder as 'asc' | 'desc' | undefined,
    });

    return { items: result.items.map(toWebsiteSummary), total: result.total };
  }

  @GrpcMethod(
    WEBSITE_CONTENT_SERVICE_NAME,
    WEBSITE_CONTENT_SERVICE_METHODS.GET_WEBSITE_PAGE,
  )
  async getWebsitePage(request: WebsitePageTarget) {
    return toWebsiteDetail(
      await this.content.getDetail({
        ...request,
        locale: this.locale(request.locale),
      }),
    );
  }

  @GrpcMethod(
    WEBSITE_CONTENT_SERVICE_NAME,
    WEBSITE_CONTENT_SERVICE_METHODS.CREATE_WEBSITE_PAGE,
  )
  async createWebsitePage(request: CreateWebsitePageRequest) {
    return toWebsiteDetail(await this.content.create(request));
  }

  @GrpcMethod(
    WEBSITE_CONTENT_SERVICE_NAME,
    WEBSITE_CONTENT_SERVICE_METHODS.WRITE_WEBSITE_PAGE,
  )
  async writeWebsitePage(request: WriteWebsitePageRequest) {
    if (!request.page) {
      throw new BadRequestException('Page is required');
    }

    return toWebsiteDetail(
      await this.content.write({
        ...request,
        locale: this.locale(request.locale),
        page: fromWebsitePage(request.page),
      }),
    );
  }

  @GrpcMethod(
    WEBSITE_CONTENT_SERVICE_NAME,
    WEBSITE_CONTENT_SERVICE_METHODS.UNPUBLISH_WEBSITE_PAGE,
  )
  unpublishWebsitePage(request: WebsitePageTarget) {
    return this.content.unpublish({
      ...request,
      locale: this.locale(request.locale),
    });
  }

  @GrpcMethod(
    WEBSITE_CONTENT_SERVICE_NAME,
    WEBSITE_CONTENT_SERVICE_METHODS.ARCHIVE_WEBSITE_PAGE,
  )
  archiveWebsitePage(request: ArchiveWebsitePageRequest) {
    return this.content.archive(request);
  }

  @GrpcMethod(
    WEBSITE_CONTENT_SERVICE_NAME,
    WEBSITE_CONTENT_SERVICE_METHODS.SET_WEBSITE_PAGE_OWNER,
  )
  setWebsitePageOwner(request: SetWebsitePageOwnerRequest) {
    return this.content.owner({ ...request, ownerId: request.ownerId ?? null });
  }

  @GrpcMethod(
    WEBSITE_CONTENT_SERVICE_NAME,
    WEBSITE_CONTENT_SERVICE_METHODS.LIST_WEBSITE_PAGE_OWNERS,
  )
  async listWebsitePageOwners() {
    return { items: await this.content.owners() };
  }

  @GrpcMethod(
    WEBSITE_CONTENT_SERVICE_NAME,
    WEBSITE_CONTENT_SERVICE_METHODS.GET_PUBLIC_WEBSITE_PAGE,
  )
  async getPublicWebsitePage(request: PublicWebsitePageRequest) {
    if (request.kind !== 'builtin' && request.kind !== 'page') {
      throw new BadRequestException('Invalid page kind');
    }

    return toPublicWebsitePage(
      await this.content.publicPage({
        ...request,
        kind: request.kind,
        locale: this.locale(request.locale),
      }),
    );
  }

  @GrpcMethod(
    WEBSITE_CONTENT_SERVICE_NAME,
    WEBSITE_CONTENT_SERVICE_METHODS.LIST_PUBLIC_WEBSITE_LINKS,
  )
  async listPublicWebsiteLinks(request: WebsiteLocaleRequest) {
    return {
      paths: await this.content.links({ locale: this.locale(request.locale) }),
    };
  }

  private locale(value: string): ContentLocale {
    if (value !== 'vi' && value !== 'en') {
      throw new BadRequestException('Invalid locale');
    }

    return value;
  }
}

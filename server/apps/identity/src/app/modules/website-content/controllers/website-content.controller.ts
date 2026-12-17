import type { Metadata } from '@grpc/grpc-js';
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
import {
  fromWebsitePage,
  toPublicWebsitePage,
  toWebsiteDetail,
  toWebsiteSummary,
} from '@common/interfaces/website-content/website-content.transport';

import { grpcCallContext } from '@common/utils/rpc.util';

import { WebsiteContentService } from '@identity/website-content/services/website-content.service';
import {
  normalizeContentList,
  requireContentLocale,
  requireContentKind,
} from '@identity/website-content/website-content.validation';

@Controller()
export class WebsiteContentController implements WebsiteContentServiceController {
  constructor(private readonly content: WebsiteContentService) {}

  @GrpcMethod(
    WEBSITE_CONTENT_SERVICE_NAME,
    WEBSITE_CONTENT_SERVICE_METHODS.LIST_WEBSITE_PAGES,
  )
  async listWebsitePages(request: WebsitePageListRequest) {
    const result = await this.content.list(normalizeContentList(request));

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
        locale: requireContentLocale(request.locale),
      }),
    );
  }

  @GrpcMethod(
    WEBSITE_CONTENT_SERVICE_NAME,
    WEBSITE_CONTENT_SERVICE_METHODS.CREATE_WEBSITE_PAGE,
  )
  async createWebsitePage(
    request: CreateWebsitePageRequest,
    metadata: Metadata,
  ) {
    return toWebsiteDetail(
      await this.content.create({
        ...request,
        processId: grpcCallContext(metadata).processId,
      }),
    );
  }

  @GrpcMethod(
    WEBSITE_CONTENT_SERVICE_NAME,
    WEBSITE_CONTENT_SERVICE_METHODS.WRITE_WEBSITE_PAGE,
  )
  async writeWebsitePage(request: WriteWebsitePageRequest, metadata: Metadata) {
    if (!request.page) {
      throw new BadRequestException('Page is required');
    }

    return toWebsiteDetail(
      await this.content.write({
        processId: grpcCallContext(metadata).processId,
        ...request,
        locale: requireContentLocale(request.locale),
        page: fromWebsitePage(request.page),
      }),
    );
  }

  @GrpcMethod(
    WEBSITE_CONTENT_SERVICE_NAME,
    WEBSITE_CONTENT_SERVICE_METHODS.UNPUBLISH_WEBSITE_PAGE,
  )
  unpublishWebsitePage(request: WebsitePageTarget, metadata: Metadata) {
    return this.content.unpublish({
      processId: grpcCallContext(metadata).processId,
      ...request,
      locale: requireContentLocale(request.locale),
    });
  }

  @GrpcMethod(
    WEBSITE_CONTENT_SERVICE_NAME,
    WEBSITE_CONTENT_SERVICE_METHODS.ARCHIVE_WEBSITE_PAGE,
  )
  archiveWebsitePage(request: ArchiveWebsitePageRequest, metadata: Metadata) {
    return this.content.archive({
      ...request,
      processId: grpcCallContext(metadata).processId,
    });
  }

  @GrpcMethod(
    WEBSITE_CONTENT_SERVICE_NAME,
    WEBSITE_CONTENT_SERVICE_METHODS.SET_WEBSITE_PAGE_OWNER,
  )
  setWebsitePageOwner(request: SetWebsitePageOwnerRequest, metadata: Metadata) {
    return this.content.owner({
      processId: grpcCallContext(metadata).processId,
      ...request,
      ownerId: request.ownerId ?? null,
    });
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
    return toPublicWebsitePage(
      await this.content.publicPage({
        ...request,
        kind: requireContentKind(request.kind),
        locale: requireContentLocale(request.locale),
      }),
    );
  }

  @GrpcMethod(
    WEBSITE_CONTENT_SERVICE_NAME,
    WEBSITE_CONTENT_SERVICE_METHODS.LIST_PUBLIC_WEBSITE_LINKS,
  )
  async listPublicWebsiteLinks(request: WebsiteLocaleRequest) {
    return {
      paths: await this.content.links({
        locale: requireContentLocale(request.locale),
      }),
    };
  }
}

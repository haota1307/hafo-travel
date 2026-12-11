import {
  Body,
  Controller,
  Get,
  Header,
  Inject,
  type OnModuleInit,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { map } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ProcessId } from '@common/decorators/process-id.decorator';
import {
  WEBSITE_CONTENT_SERVICE_NAME,
  type WebsiteContentServiceClient,
} from '@common/interfaces/grpc/identity/v1/identity';
import {
  fromPublicWebsitePage,
  fromWebsiteDetail,
  fromWebsiteSummary,
  toWebsitePage,
} from '@common/interfaces/website-content.transport';
import { requestGrpc } from '@common/utils/rpc.util';

import {
  ChangeContentArchiveDto,
  ChangeContentOwnerDto,
  ContentListDto,
  ContentLocaleDto,
  CreateContentDto,
  PublicContentQueryDto,
  validateContentData,
  WriteContentDto,
} from './website-content.dto';

@ApiTags('Website content')
@Authorization({ secured: true })
@Controller('website-content')
export class WebsiteContentController implements OnModuleInit {
  private content!: WebsiteContentServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.IDENTITY_SERVICE) private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.content = this.client.getService<WebsiteContentServiceClient>(
      WEBSITE_CONTENT_SERVICE_NAME,
    );
  }

  @Get()
  @Permissions([
    PERMISSION.UI_DASHBOARD_CONTENT,
    PERMISSION.WEBSITE_CONTENT_READ,
  ])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List website content and publication states' })
  list(
    @Query()
    { ownerId, viStatus, enStatus, archived, ...query }: ContentListDto,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.content.listWebsitePages,
      {
        ...query,
        ownerIds: ownerId ?? [],
        viStatus: viStatus ?? [],
        enStatus: enStatus ?? [],
        archived: archived ?? false,
      },
      { processId },
    ).pipe(
      map(({ items, total }) => ({
        items: items.map(fromWebsiteSummary),
        total,
      })),
    );
  }

  @Get('owners')
  @Permissions([
    PERMISSION.UI_DASHBOARD_CONTENT,
    PERMISSION.WEBSITE_CONTENT_READ,
  ])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List internal staff choices for website content' })
  owners(@ProcessId() processId: string) {
    return requestGrpc(
      this.content.listWebsitePageOwners,
      {},
      { processId },
    ).pipe(map(({ items }) => items));
  }

  @Get(':id')
  @Permissions([
    PERMISSION.UI_DASHBOARD_CONTENT,
    PERMISSION.WEBSITE_CONTENT_READ,
  ])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Read the website draft for one language' })
  detail(
    @Param('id') id: string,
    @Query() { locale }: ContentLocaleDto,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.content.getWebsitePage,
      { id, locale },
      { processId },
    ).pipe(map(fromWebsiteDetail));
  }

  @Post()
  @Permissions([
    PERMISSION.UI_DASHBOARD_CONTENT,
    PERMISSION.WEBSITE_CONTENT_CREATE,
  ])
  @ApiOperation({ summary: 'Create a website page with a Vietnamese draft' })
  create(@Body() { title }: CreateContentDto, @ProcessId() processId: string) {
    return requestGrpc(
      this.content.createWebsitePage,
      { title },
      { processId },
    ).pipe(map(fromWebsiteDetail));
  }

  @Patch(':id/drafts/:locale')
  @Permissions([
    PERMISSION.UI_DASHBOARD_CONTENT,
    PERMISSION.WEBSITE_CONTENT_UPDATE,
  ])
  @ApiOperation({ summary: 'Save a website draft' })
  draft(
    @Param('id') id: string,
    @Param() { locale }: ContentLocaleDto,
    @Body() { version, page }: WriteContentDto,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.content.writeWebsitePage,
      {
        id,
        locale,
        version,
        page: toWebsitePage(validateContentData(page)),
        publish: false,
      },
      { processId },
    ).pipe(map(fromWebsiteDetail));
  }

  @Post(':id/publish/:locale')
  @Permissions([
    PERMISSION.UI_DASHBOARD_CONTENT,
    PERMISSION.WEBSITE_CONTENT_UPDATE,
    PERMISSION.WEBSITE_CONTENT_PUBLISH,
  ])
  @ApiOperation({ summary: 'Publish a website page in one language' })
  publish(
    @Param('id') id: string,
    @Param() { locale }: ContentLocaleDto,
    @Body() { version, page }: WriteContentDto,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.content.writeWebsitePage,
      {
        id,
        locale,
        version,
        page: toWebsitePage(validateContentData(page)),
        publish: true,
      },
      { processId },
    ).pipe(map(fromWebsiteDetail));
  }

  @Post(':id/unpublish/:locale')
  @Permissions([
    PERMISSION.UI_DASHBOARD_CONTENT,
    PERMISSION.WEBSITE_CONTENT_PUBLISH,
  ])
  @ApiOperation({ summary: 'Unpublish a website page in one language' })
  unpublish(
    @Param('id') id: string,
    @Param() { locale }: ContentLocaleDto,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.content.unpublishWebsitePage,
      { id, locale },
      { processId },
    );
  }

  @Patch(':id/archive')
  @Permissions([
    PERMISSION.UI_DASHBOARD_CONTENT,
    PERMISSION.WEBSITE_CONTENT_ARCHIVE,
  ])
  @ApiOperation({ summary: 'Soft-delete or restore a website page' })
  archive(
    @Param('id') id: string,
    @Body() { archived }: ChangeContentArchiveDto,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.content.archiveWebsitePage,
      { id, archived },
      { processId },
    );
  }

  @Patch(':id/owner')
  @Permissions([
    PERMISSION.UI_DASHBOARD_CONTENT,
    PERMISSION.WEBSITE_CONTENT_UPDATE,
  ])
  @ApiOperation({ summary: 'Assign or clear the owner of a website page' })
  setOwner(
    @Param('id') id: string,
    @Body() { ownerId }: ChangeContentOwnerDto,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.content.setWebsitePageOwner,
      { id, ownerId: ownerId ?? undefined },
      { processId },
    );
  }
}

@ApiTags('Public website content')
@Authorization({ secured: false })
@Controller('public/website-content')
export class PublicWebsiteContentController implements OnModuleInit {
  private content!: WebsiteContentServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.IDENTITY_SERVICE) private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.content = this.client.getService<WebsiteContentServiceClient>(
      WEBSITE_CONTENT_SERVICE_NAME,
    );
  }

  @Get('pages/:key')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Read a published website page in one language' })
  detail(
    @Param('key') key: string,
    @Query() { locale, kind }: PublicContentQueryDto,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.content.getPublicWebsitePage,
      { key, locale, kind },
      { processId },
    ).pipe(map(fromPublicWebsitePage));
  }

  @Get('links')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Read public website link destinations' })
  links(@Query() { locale }: ContentLocaleDto, @ProcessId() processId: string) {
    return requestGrpc(
      this.content.listPublicWebsiteLinks,
      { locale },
      { processId },
    ).pipe(map(({ paths }) => paths));
  }
}

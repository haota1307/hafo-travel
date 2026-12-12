import {
  Controller,
  Get,
  Header,
  Inject,
  type OnModuleInit,
  Param,
  Query,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { map } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { Authorization } from '@common/decorators/authorization.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import {
  ContentLocaleDto,
  PublicContentQueryDto,
} from '@common/interfaces/gateway/website-content/website-content-request.dto';
import {
  WEBSITE_CONTENT_SERVICE_NAME,
  type WebsiteContentServiceClient,
} from '@common/interfaces/grpc/identity/v1/identity';
import { fromPublicWebsitePage } from '@common/interfaces/website-content/website-content.transport';
import { requestGrpcRead, type GrpcReadContext } from '@common/utils/rpc.util';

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
    @ReadGrpcContext() grpcContext: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.content.getPublicWebsitePage,
      { key, locale, kind },
      grpcContext,
    ).pipe(map(fromPublicWebsitePage));
  }

  @Get('links')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Read public website link destinations' })
  links(
    @Query() { locale }: ContentLocaleDto,
    @ReadGrpcContext() grpcContext: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.content.listPublicWebsiteLinks,
      { locale },
      grpcContext,
    ).pipe(map(({ paths }) => paths));
  }
}

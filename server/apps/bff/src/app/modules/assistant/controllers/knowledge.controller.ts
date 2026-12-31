import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Inject,
  type OnModuleInit,
  Param,
  Post,
  Put,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiTags } from '@nestjs/swagger';
import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import {
  KnowledgeBatchDto,
  KnowledgeKeyDto,
  KnowledgeDraftDto,
  KnowledgeToggleDto,
  KnowledgeQueryDto,
} from '@common/interfaces/gateway/ai-agent/knowledge-request.dto';
import {
  KNOWLEDGE_SERVICE_NAME,
  type KnowledgeServiceClient,
} from '@common/interfaces/grpc/ai-agent/v1/ai-agent';
import {
  requestGrpc,
  requestGrpcRead,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

const read = [PERMISSION.UI_DASHBOARD_KNOWLEDGE, PERMISSION.KNOWLEDGE_READ];

@ApiTags('Knowledge')
@Authorization({ secured: true })
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
@Controller('knowledge')
export class KnowledgeController implements OnModuleInit {
  private knowledge!: KnowledgeServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.AI_AGENT_SERVICE) private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.knowledge = this.client.getService<KnowledgeServiceClient>(
      KNOWLEDGE_SERVICE_NAME,
    );
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @Permissions(read)
  list(@ReadGrpcContext() context: GrpcReadContext) {
    return requestGrpcRead(this.knowledge.list, {}, context);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @Permissions(read)
  detail(
    @Param() key: KnowledgeKeyDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(this.knowledge.read, key, context);
  }

  @Post()
  @Permissions([...read, PERMISSION.KNOWLEDGE_CREATE])
  create(
    @Body() draft: KnowledgeDraftDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpc(this.knowledge.create, draft, context);
  }

  @Put(':id')
  @Permissions([...read, PERMISSION.KNOWLEDGE_UPDATE])
  update(
    @Param() { id }: KnowledgeKeyDto,
    @Body() draft: KnowledgeDraftDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpc(this.knowledge.update, { id, draft }, context);
  }

  @Delete(':id')
  @Permissions([...read, PERMISSION.KNOWLEDGE_DELETE])
  remove(
    @Param() key: KnowledgeKeyDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpc(this.knowledge.delete, key, context);
  }

  @Put(':id/enabled')
  @Permissions([...read, PERMISSION.KNOWLEDGE_UPDATE])
  toggle(
    @Param() { id }: KnowledgeKeyDto,
    @Body() { enabled }: KnowledgeToggleDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpc(
      this.knowledge.setEnabled,
      { id, enabled },
      { ...context, deadline: Date.now() + 45000 },
      45000,
    );
  }

  @Post('bulk-enable')
  @Permissions([...read, PERMISSION.KNOWLEDGE_UPDATE])
  bulkEnable(
    @Body() batch: KnowledgeBatchDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpc(
      this.knowledge.bulkEnable,
      batch,
      { ...context, deadline: Date.now() + 45000 },
      45000,
    );
  }

  @Post('bulk-disable')
  @Permissions([...read, PERMISSION.KNOWLEDGE_UPDATE])
  bulkDisable(
    @Body() batch: KnowledgeBatchDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpc(this.knowledge.bulkDisable, batch, context);
  }

  @Post(':id/sync')
  @Permissions([...read, PERMISSION.KNOWLEDGE_UPDATE])
  sync(
    @Param() key: KnowledgeKeyDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpc(
      this.knowledge.sync,
      key,
      { ...context, deadline: Date.now() + 45000 },
      45000,
    );
  }

  @Post('preview')
  @Permissions(read)
  preview(
    @Body() query: KnowledgeQueryDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpc(
      this.knowledge.preview,
      query,
      { ...context, deadline: Date.now() + 30000 },
      30000,
    );
  }
}

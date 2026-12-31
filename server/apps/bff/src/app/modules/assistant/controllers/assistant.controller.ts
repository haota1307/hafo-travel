import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Inject,
  type OnModuleInit,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { Authorization } from '@common/decorators/authorization.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import {
  AccountMessageDto,
  GuestMessageDto,
} from '@common/interfaces/gateway/ai-agent/assistant-request.dto';
import {
  CONVERSATION_SERVICE_NAME,
  type ConversationServiceClient,
  ASSISTANT_SERVICE_NAME,
  type AssistantServiceClient,
} from '@common/interfaces/grpc/ai-agent/v1/ai-agent';
import { envNumber } from '@common/utils/env-number.util';
import {
  requestGrpcRead,
  requestGrpc,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

const chatLimit = {
  default: {
    limit: () => envNumber('AI_AGENT_CHAT_PER_MINUTE', 12, undefined, 1),
    ttl: 60000,
  },
};

@ApiTags('Assistant')
@Authorization({ secured: true })
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
@Controller()
export class AssistantController implements OnModuleInit {
  private conversations!: ConversationServiceClient;
  private service!: AssistantServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.AI_AGENT_SERVICE) private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.conversations = this.client.getService<ConversationServiceClient>(
      CONVERSATION_SERVICE_NAME,
    );
    this.service = this.client.getService<AssistantServiceClient>(
      ASSISTANT_SERVICE_NAME,
    );
  }

  @Post('public/assistant/messages')
  @Authorization({ secured: false })
  @Throttle(chatLimit)
  guest(
    @Body() body: GuestMessageDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpc(
      this.service.send,
      {
        locale: body.locale,
        message: body.message,
        selection: body.selection,
        history: body.history ?? [],
        summary: body.summary ?? undefined,
      },
      { ...context, deadline: Date.now() + 45000 },
      45000,
    );
  }

  @Post('account/assistant/messages')
  @Throttle(chatLimit)
  send(
    @Body() body: AccountMessageDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpc(
      this.service.send,
      {
        locale: body.locale,
        message: body.message,
        selection: body.selection,
        conversationId: body.conversationId ?? undefined,
        userId: actor.userId,
        history: [],
      },
      { ...context, deadline: Date.now() + 45000 },
      45000,
    );
  }

  @Get('account/assistant/conversations')
  @Header('Cache-Control', 'no-store')
  list(
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.conversations.list,
      { userId: actor.userId },
      context,
    );
  }

  @Get('account/assistant/conversations/:id')
  @Header('Cache-Control', 'no-store')
  read(
    @Param('id', ParseUUIDPipe) id: string,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.conversations.read,
      { userId: actor.userId, id },
      context,
    );
  }

  @Delete('account/assistant/conversations/:id')
  delete(
    @Param('id', ParseUUIDPipe) id: string,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpc(
      this.conversations.delete,
      { userId: actor.userId, id },
      context,
    );
  }

  @Get('account/assistant/preferences')
  @Header('Cache-Control', 'no-store')
  preferences(
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.conversations.listPreferences,
      { userId: actor.userId },
      context,
    );
  }

  @Put('account/assistant/preferences/:id')
  confirm(
    @Param('id', ParseUUIDPipe) id: string,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpc(
      this.conversations.confirmPreference,
      { userId: actor.userId, id },
      context,
    );
  }

  @Delete('account/assistant/preferences/:id')
  forget(
    @Param('id', ParseUUIDPipe) id: string,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpc(
      this.conversations.forgetPreference,
      { userId: actor.userId, id },
      context,
    );
  }
}

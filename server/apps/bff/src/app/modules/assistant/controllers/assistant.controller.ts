import { PassThrough } from 'node:stream';
import {
  Headers,
  StreamableFile,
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
  type AssistantRequest,
} from '@common/interfaces/grpc/ai-agent/v1/ai-agent';
import {
  requestGrpcRead,
  requestGrpc,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

import { CONFIGURATION } from '@bff/config';

const chatLimit = {
  default: {
    limit: CONFIGURATION.AI_AGENT_CHAT_PER_MINUTE,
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

  private message(
    input: AssistantRequest,
    context: GrpcReadContext,
    accept?: string,
  ) {
    const options = { ...context, deadline: Date.now() + 45000 };

    if (accept !== 'text/event-stream') {
      return requestGrpc(this.service.send, input, options, 45000);
    }

    const stream = new PassThrough();
    const subscription = requestGrpc(
      this.service.stream,
      input,
      options,
      45000,
    ).subscribe({
      next: (event) => {
        stream.write('data: ' + JSON.stringify(event) + '\n\n');
      },
      complete: () => stream.end(),
      error: () => stream.end('data: {"error":true}\n\n'),
    });
    stream.once('close', () => subscription.unsubscribe());

    return new StreamableFile(stream, {
      type: 'text/event-stream; charset=utf-8',
    });
  }

  @Post('public/assistant/messages')
  @Authorization({ secured: false })
  @Throttle(chatLimit)
  @Header('Cache-Control', 'no-store, no-transform')
  @Header('X-Accel-Buffering', 'no')
  guest(
    @Body() body: GuestMessageDto,
    @ReadGrpcContext() context: GrpcReadContext,
    @Headers('accept') accept?: string,
  ) {
    return this.message(
      {
        locale: body.locale,
        message: body.message,
        selection: body.selection,
        history: body.history ?? [],
        summary: body.summary ?? undefined,
      },
      context,
      accept,
    );
  }

  @Post('account/assistant/messages')
  @Throttle(chatLimit)
  @Header('Cache-Control', 'no-store, no-transform')
  @Header('X-Accel-Buffering', 'no')
  send(
    @Body() body: AccountMessageDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
    @Headers('accept') accept?: string,
  ) {
    return this.message(
      {
        locale: body.locale,
        message: body.message,
        selection: body.selection,
        conversationId: body.conversationId ?? undefined,
        userId: actor.userId,
        history: [],
      },
      context,
      accept,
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

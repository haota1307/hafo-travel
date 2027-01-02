import { RedisModule } from '@common/configuration/redis.config';
import { ChatAccess } from '@bff/assistant/services/chat-access.service';
import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';
import { AssistantController } from '@bff/assistant/controllers/assistant.controller';
import { KnowledgeController } from '@bff/assistant/controllers/knowledge.controller';

@Module({
  imports: [
    RedisModule,
    ClientsModule.registerAsync([
      GrpcProvider(GRPC_SERVICES.IDENTITY_SERVICE),
      GrpcProvider(GRPC_SERVICES.AI_AGENT_SERVICE),
    ]),
  ],
  providers: [ChatAccess],
  controllers: [AssistantController, KnowledgeController],
})
export class AssistantModule {}

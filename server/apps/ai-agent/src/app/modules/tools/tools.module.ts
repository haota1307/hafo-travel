import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClientsModule } from '@nestjs/microservices';
import { RedisProvider } from '@common/configuration/redis.config';
import { KnowledgeCache } from '@ai-agent/tools/services/knowledge-cache.service';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';
import { AgentConfiguration } from '@ai-agent/config/agent.configuration';
import { AgentRepository } from '@ai-agent/agent/repositories/agent.repository';
import { OpenAiService } from '@ai-agent/agent/services/open-ai.service';
import { KnowledgeService } from '@ai-agent/tools/services/knowledge.service';
import { ToolsRepository } from '@ai-agent/tools/repositories/tools.repository';
import { ToolsService } from '@ai-agent/tools/services/tools.service';
import { KnowledgeController } from '@ai-agent/tools/controllers/knowledge.controller';
import { KnowledgeRepository } from '@ai-agent/tools/repositories/knowledge.repository';

@Module({
  imports: [
    ClientsModule.registerAsync([
      GrpcProvider(GRPC_SERVICES.BOOKING_SERVICE),
      GrpcProvider(GRPC_SERVICES.IDENTITY_SERVICE),
    ]),
  ],
  controllers: [KnowledgeController],
  providers: [
    {
      provide: AgentConfiguration,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        config.getOrThrow<AgentConfiguration>('AGENT_CONFIG'),
    },
    KnowledgeRepository,
    RedisProvider,
    KnowledgeCache,
    ToolsService,
    KnowledgeService,
    ToolsRepository,
    OpenAiService,
    AgentRepository,
  ],
  exports: [KnowledgeService, AgentConfiguration, ToolsService, OpenAiService],
})
export class ToolsModule {}

import { KafkaModule } from '@common/kafka';
import { KnowledgeConsumer } from '@ai-agent/tools/knowledge.consumer';
import { ToolsModule } from '@ai-agent/tools/tools.module';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { TypeOrmProviders } from '@common/configuration/type-orm.config';
import { AgentModule } from '@ai-agent/agent/agent.module';
import { CONFIGURATION } from '@ai-agent/config';

@Module({
  controllers: [KnowledgeConsumer],
  imports: [
    ToolsModule,
    KafkaModule.forRoot({
      ...CONFIGURATION.KAFKA_CONFIG,
      startPosition: 'EARLIEST',
      consumeReplay: true,
    }),
    ConfigModule.forRoot({ isGlobal: true, load: [() => CONFIGURATION] }),
    TypeOrmProviders,
    AgentModule,
  ],
})
export class AppModule {}

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { TypeOrmProviders } from '@common/configuration/type-orm.config';
import { AgentModule } from '@ai-agent/agent/agent.module';
import { CONFIGURATION } from '@ai-agent/config';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [() => CONFIGURATION] }),
    TypeOrmProviders,
    AgentModule,
  ],
})
export class AppModule {}

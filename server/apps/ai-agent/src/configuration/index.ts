import { KafkaConfiguration } from '@common/configuration/kafka.config';
import { Type } from 'class-transformer';
import { ValidateNested } from 'class-validator';

import { AppConfiguration } from '@common/configuration/app.config';
import { RedisConfiguration } from '@common/configuration/redis.config';
import { BaseConfiguration } from '@common/configuration/base.config';
import { createConfiguration } from '@common/configuration/create-configuration';
import { GrpcConfiguration } from '@common/configuration/grpc.config';
import { TypeOrmConfiguration } from '@common/configuration/type-orm.config';

import { AgentConfiguration } from '@ai-agent/config/agent.configuration';

class Configuration extends BaseConfiguration {
  KAFKA_CONFIG = new KafkaConfiguration({
    clientId: 'ai-agent',
    groupId: 'ai-agent',
    mode: 'BOTH',
    required: false,
  });
  @ValidateNested()
  @Type(() => RedisConfiguration)
  REDIS_CONFIG = new RedisConfiguration();

  @ValidateNested()
  @Type(() => AgentConfiguration)
  AGENT_CONFIG = new AgentConfiguration();

  @ValidateNested()
  @Type(() => GrpcConfiguration)
  GRPC_SERV = new GrpcConfiguration();

  @ValidateNested()
  @Type(() => AppConfiguration)
  APP_CONFIG = new AppConfiguration();

  @ValidateNested()
  @Type(() => TypeOrmConfiguration)
  TYPEORM_CONFIG = new TypeOrmConfiguration({
    DATABASE: process.env['AI_AGENT_POSTGRES_DATABASE'] || 'ai_agent',
  });
}

export const CONFIGURATION = createConfiguration(Configuration);
export type TConfiguration = typeof CONFIGURATION;

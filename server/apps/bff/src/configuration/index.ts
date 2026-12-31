import { Type } from 'class-transformer';
import { IsInt, Min, Max, ValidateNested } from 'class-validator';

import { AppConfiguration } from '@common/configuration/app.config';
import { BaseConfiguration } from '@common/configuration/base.config';
import { createConfiguration } from '@common/configuration/create-configuration';
import { GrpcConfiguration } from '@common/configuration/grpc.config';
import { RedisConfiguration } from '@common/configuration/redis.config';

class Configuration extends BaseConfiguration {
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  AI_AGENT_CHAT_PER_MINUTE = Number(
    process.env['AI_AGENT_CHAT_PER_MINUTE'] || 12,
  );

  @ValidateNested()
  @Type(() => GrpcConfiguration)
  GRPC_SERV = new GrpcConfiguration();

  @ValidateNested()
  @Type(() => AppConfiguration)
  APP_CONFIG = new AppConfiguration();

  @ValidateNested()
  @Type(() => RedisConfiguration)
  REDIS_CONFIG = new RedisConfiguration();
}

export const CONFIGURATION = createConfiguration(Configuration);
export type TConfiguration = typeof CONFIGURATION;

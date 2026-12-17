import { Type } from 'class-transformer';
import { ValidateNested } from 'class-validator';

import { AppConfiguration } from '@common/configuration/app.config';
import { KafkaConfiguration } from '@common/configuration/kafka.config';
import { BaseConfiguration } from '@common/configuration/base.config';
import { createConfiguration } from '@common/configuration/create-configuration';
import { GrpcConfiguration } from '@common/configuration/grpc.config';
import { RedisConfiguration } from '@common/configuration/redis.config';
import { MongoConfig } from '@common/configuration/mongo.config';

import { AuthConfiguration } from '@identity/config/auth.configuration';

class Configuration extends BaseConfiguration {
  KAFKA_CONFIG = new KafkaConfiguration({
    clientId: 'identity',
    groupId: 'identity',
    mode: 'BOTH',
  });

  @ValidateNested()
  @Type(() => GrpcConfiguration)
  GRPC_SERV = new GrpcConfiguration();

  @ValidateNested()
  @Type(() => AppConfiguration)
  APP_CONFIG = new AppConfiguration();

  @ValidateNested()
  @Type(() => MongoConfig)
  MONGO_CONFIG = new MongoConfig({
    DB_NAME: process.env['IDENTITY_MONGODB_DB_NAME'] || 'identity',
  });

  @ValidateNested()
  @Type(() => RedisConfiguration)
  REDIS_CONFIG = new RedisConfiguration();

  @ValidateNested()
  @Type(() => AuthConfiguration)
  AUTH_CONFIG = new AuthConfiguration();
}

export const CONFIGURATION = createConfiguration(Configuration);
export type TConfiguration = typeof CONFIGURATION;

import { Type } from 'class-transformer';
import { IsString, ValidateNested } from 'class-validator';

import { AppConfiguration } from '@common/configuration/app.config';
import { BaseConfiguration } from '@common/configuration/base.config';
import { createConfiguration } from '@common/configuration/create-configuration';
import { GrpcConfiguration } from '@common/configuration/grpc.config';
import { KafkaConfiguration } from '@common/configuration/kafka.config';
import { publicWebOrigin } from '@common/configuration/public-origin.config';
import { RedisConfiguration } from '@common/configuration/redis.config';
import { TypeOrmConfiguration } from '@common/configuration/type-orm.config';

class Configuration extends BaseConfiguration {
  @IsString()
  AUTH_PUBLIC_ORIGIN = publicWebOrigin();

  KAFKA_CONFIG = new KafkaConfiguration({
    clientId: 'booking',
    groupId: 'booking',
    mode: 'BOTH',
  });

  @ValidateNested()
  @Type(() => GrpcConfiguration)
  GRPC_SERV = new GrpcConfiguration();

  @ValidateNested()
  @Type(() => AppConfiguration)
  APP_CONFIG = new AppConfiguration();

  @ValidateNested()
  @Type(() => RedisConfiguration)
  REDIS_CONFIG = new RedisConfiguration();

  @ValidateNested()
  @Type(() => TypeOrmConfiguration)
  TYPEORM_CONFIG = new TypeOrmConfiguration({
    DATABASE: process.env['BOOKING_POSTGRES_DATABASE'] || 'booking',
  });
}

export const CONFIGURATION = createConfiguration(Configuration);
export type TConfiguration = typeof CONFIGURATION;

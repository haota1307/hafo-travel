import { Type } from 'class-transformer';
import { IsInt, Min, ValidateNested } from 'class-validator';

import { AppConfiguration } from '@common/configuration/app.config';
import { BaseConfiguration } from '@common/configuration/base.config';
import { createConfiguration } from '@common/configuration/create-configuration';
import { GrpcConfiguration } from '@common/configuration/grpc.config';
import { RedisConfiguration } from '@common/configuration/redis.config';

import { KafkaConfiguration } from '@common/configuration/kafka.config';
import { TypeOrmConfiguration } from '@common/configuration/type-orm.config';

import { EmailConfiguration } from '@notification/config/email.configuration';

class Configuration extends BaseConfiguration {
  @ValidateNested()
  @Type(() => RedisConfiguration)
  REDIS_CONFIG = new RedisConfiguration();

  @IsInt()
  @Min(1)
  NOTIFICATION_RETENTION_DAYS = Number(
    process.env['NOTIFICATION_RETENTION_DAYS'] || 180,
  );

  KAFKA_CONFIG = new KafkaConfiguration({
    clientId: 'notification',
    groupId: 'notification',
    mode: 'CONSUMER',
    required: false,
  });

  @ValidateNested()
  @Type(() => TypeOrmConfiguration)
  TYPEORM_CONFIG = new TypeOrmConfiguration({
    DATABASE: process.env['NOTIFICATION_POSTGRES_DATABASE'] || 'notification',
  });

  @ValidateNested()
  @Type(() => GrpcConfiguration)
  GRPC_SERV = new GrpcConfiguration();

  @ValidateNested()
  @Type(() => AppConfiguration)
  APP_CONFIG = new AppConfiguration();

  @ValidateNested()
  @Type(() => EmailConfiguration)
  EMAIL_CONFIG = new EmailConfiguration();
}

export const CONFIGURATION = createConfiguration(Configuration);
export type TConfiguration = typeof CONFIGURATION;

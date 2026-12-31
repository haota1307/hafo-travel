import { Type } from 'class-transformer';
import { IsInt, Min, Max, ValidateNested } from 'class-validator';

import { AppConfiguration } from '@common/configuration/app.config';
import { BaseConfiguration } from '@common/configuration/base.config';
import { createConfiguration } from '@common/configuration/create-configuration';
import { GrpcConfiguration } from '@common/configuration/grpc.config';
import { KafkaConfiguration } from '@common/configuration/kafka.config';
import { TypeOrmConfiguration } from '@common/configuration/type-orm.config';

import { ProviderConfiguration } from '@payment/config/provider.configuration';

class Configuration extends BaseConfiguration {
  PROVIDER_CONFIG = new ProviderConfiguration();

  KAFKA_CONFIG = new KafkaConfiguration({
    clientId: 'payment',
    groupId: 'payment',
    mode: 'BOTH',
  });

  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  PAYMENT_EXPIRY_MINUTES = Number(process.env['PAYMENT_EXPIRY_MINUTES'] || 15);

  @ValidateNested()
  @Type(() => GrpcConfiguration)
  GRPC_SERV = new GrpcConfiguration();

  @ValidateNested()
  @Type(() => AppConfiguration)
  APP_CONFIG = new AppConfiguration();

  @ValidateNested()
  @Type(() => TypeOrmConfiguration)
  TYPEORM_CONFIG = new TypeOrmConfiguration({
    DATABASE: process.env['PAYMENT_POSTGRES_DATABASE'] || 'payment',
  });
}

export const CONFIGURATION = createConfiguration(Configuration);
export type TConfiguration = typeof CONFIGURATION;

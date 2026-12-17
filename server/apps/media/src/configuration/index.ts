import { Type } from 'class-transformer';
import { ValidateNested } from 'class-validator';

import { AppConfiguration } from '@common/configuration/app.config';
import { BaseConfiguration } from '@common/configuration/base.config';
import { createConfiguration } from '@common/configuration/create-configuration';
import { GrpcConfiguration } from '@common/configuration/grpc.config';
import { KafkaConfiguration } from '@common/configuration/kafka.config';
import { MongoConfig } from '@common/configuration/mongo.config';

import { CloudinaryConfiguration } from '@media/config/cloudinary.configuration';

class Configuration extends BaseConfiguration {
  KAFKA_CONFIG = new KafkaConfiguration({
    clientId: 'media',
    groupId: 'media',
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
    DB_NAME: process.env['MEDIA_MONGODB_DB_NAME'] || 'media',
  });

  @ValidateNested()
  @Type(() => CloudinaryConfiguration)
  CLOUDINARY_CONFIG = new CloudinaryConfiguration();
}

export const CONFIGURATION = createConfiguration(Configuration);
export type TConfiguration = typeof CONFIGURATION;

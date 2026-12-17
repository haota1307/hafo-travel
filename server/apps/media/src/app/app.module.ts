import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { KafkaModule } from '@common/kafka';
import { MongoProvider } from '@common/configuration/mongo.config';

import { CONFIGURATION, type TConfiguration } from '@media/config';
import { MediaModule } from '@media/media.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [() => CONFIGURATION] }),
    KafkaModule.forRoot({
      ...CONFIGURATION.KAFKA_CONFIG,
      startPosition: 'EARLIEST',
    }),
    MongoProvider,
    MediaModule,
  ],
})
export class AppModule {
  static CONFIGURATION: TConfiguration = CONFIGURATION;
}

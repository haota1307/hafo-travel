import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { KafkaModule } from '@common/kafka';
import { MongoProvider } from '@common/configuration/mongo.config';

import { AuditModule } from '@audit/audit.module';
import { CONFIGURATION, type TConfiguration } from '@audit/config';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [() => CONFIGURATION] }),
    KafkaModule.forRoot({
      ...CONFIGURATION.KAFKA_CONFIG,
      startPosition: 'EARLIEST',
    }),
    MongoProvider,
    AuditModule,
  ],
})
export class AppModule {
  static CONFIGURATION: TConfiguration = CONFIGURATION;
}

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { KafkaModule } from '@common/kafka';
import { MongoProvider } from '@common/configuration/mongo.config';

import { AuthModule } from '@identity/auth/auth.module';
import { CONFIGURATION, TConfiguration } from '@identity/config';
import {
  NotificationOutboxModule,
  NotificationOutboxPublisher,
} from '@identity/notification-outbox/notification-outbox.module';
import { RoleModule } from '@identity/role/role.module';
import { SiteSettingsModule } from '@identity/site-settings/site-settings.module';
import { UserModule } from '@identity/user/user.module';
import { WebsiteContentModule } from '@identity/website-content/website-content.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [() => CONFIGURATION] }),
    KafkaModule.forRoot({
      ...CONFIGURATION.KAFKA_CONFIG,
      startPosition: 'EARLIEST',
      consumeReplay: true,
    }),
    MongoProvider,
    AuthModule,
    NotificationOutboxModule,
    RoleModule,
    SiteSettingsModule,
    UserModule,
    WebsiteContentModule,
  ],
  controllers: [],
  providers: [NotificationOutboxPublisher],
})
export class AppModule {
  static CONFIGURATION: TConfiguration = CONFIGURATION;
}

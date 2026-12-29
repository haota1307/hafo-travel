import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { KafkaModule } from '@common/kafka';
import { InboxModule } from '@notification/inbox.module';
import { CONFIGURATION } from '@notification/config';
import { NotificationModule } from '@notification/notification.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [() => CONFIGURATION] }),
    KafkaModule.forRoot({
      ...CONFIGURATION.KAFKA_CONFIG,
      startPosition: 'EARLIEST',
      consumeReplay: true,
    }),
    InboxModule,
    NotificationModule,
  ],
})
export class AppModule {}

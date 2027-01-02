import { PaymentAdjustmentConsumer } from '@payment/transaction/controllers/payment-adjustment.consumer';
import { NotificationOutboxModule } from '@common/notification-delivery/postgres.module';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { PostgresAuditModule } from '@common/audit-delivery/postgres.module';
import { TypeOrmProviders } from '@common/configuration/type-orm.config';
import { KafkaModule } from '@common/kafka';

import { CONFIGURATION } from '@payment/config';
import { RefundModule } from '@payment/refund/refund.module';
import { PaymentSyncWorker } from '@payment/transaction/services/payment-sync.worker';
import { TransactionModule } from '@payment/transaction/transaction.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [() => CONFIGURATION] }),
    TypeOrmProviders,
    KafkaModule.forRoot({
      ...CONFIGURATION.KAFKA_CONFIG,
      startPosition: 'EARLIEST',
    }),
    PostgresAuditModule.forRoot('payment'),
    NotificationOutboxModule,
    RefundModule,
    TransactionModule,
  ],
  providers: [PaymentSyncWorker],
  controllers: [PaymentAdjustmentConsumer],
})
export class AppModule {}

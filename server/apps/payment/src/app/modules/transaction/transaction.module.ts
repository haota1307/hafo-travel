import { PaymentAdjustmentService } from '@payment/transaction/services/payment-adjustment.service';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { IncomingTransferEntity } from '@common/entities/incoming-transfer.entity';
import { PaymentEntity } from '@common/entities/payment.entity';

import { PaymentClock } from '@payment/common/payment-clock';
import { ProviderModule } from '@payment/provider/provider.module';
import { PaymentSyncController } from '@payment/transaction/controllers/payment-sync.controller';
import { PaymentWebhookController } from '@payment/transaction/controllers/payment-webhook.controller';
import { ReconciliationController } from '@payment/transaction/controllers/reconciliation.controller';
import { TransactionReadController } from '@payment/transaction/controllers/transaction-read.controller';
import { TransactionController } from '@payment/transaction/controllers/transaction.controller';
import { PaymentEvents } from '@payment/transaction/payment-events';
import { IncomingTransferRepository } from '@payment/transaction/repositories/incoming-transfer.repository';
import { PaymentOutboxRepository } from '@payment/transaction/repositories/payment-outbox.repository';
import { ReconciliationRepository } from '@payment/transaction/repositories/reconciliation.repository';
import { TransactionReadRepository } from '@payment/transaction/repositories/transaction-read.repository';
import { PaymentSyncRepository } from '@payment/transaction/repositories/payment-sync.repository';
import { TransactionRepository } from '@payment/transaction/repositories/transaction.repository';
import { IncomingTransferService } from '@payment/transaction/services/incoming-transfer.service';
import { PaymentExpiryWorker } from '@payment/transaction/services/payment-expiry.worker';
import { PaymentOutboxPublisher } from '@payment/transaction/services/payment-outbox.publisher';
import { ReconciliationService } from '@payment/transaction/services/reconciliation.service';
import { TransactionReadService } from '@payment/transaction/services/transaction-read.service';
import { PaymentSyncService } from '@payment/transaction/services/payment-sync.service';
import { TransactionService } from '@payment/transaction/services/transaction.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([PaymentEntity, IncomingTransferEntity]),
    ProviderModule,
  ],
  controllers: [
    TransactionController,
    PaymentWebhookController,
    PaymentSyncController,
    TransactionReadController,
    ReconciliationController,
  ],
  providers: [
    PaymentAdjustmentService,
    PaymentClock,
    PaymentSyncRepository,
    TransactionRepository,
    TransactionService,
    TransactionReadRepository,
    TransactionReadService,
    ReconciliationRepository,
    ReconciliationService,
    IncomingTransferRepository,
    IncomingTransferService,
    PaymentEvents,
    PaymentOutboxRepository,
    PaymentOutboxPublisher,
    PaymentExpiryWorker,
    PaymentSyncService,
  ],
  exports: [
    PaymentAdjustmentService,
    PaymentClock,
    PaymentEvents,
    PaymentSyncService,
  ],
})
export class TransactionModule {}

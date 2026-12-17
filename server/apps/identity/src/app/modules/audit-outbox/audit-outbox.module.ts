import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { AuditOutboxDestination } from '@common/schemas/audit-outbox.schema';
import { UserDestination } from '@common/schemas/user.schema';

import { AuditReceiptConsumer } from '@identity/audit-outbox/consumers/audit-receipt.consumer';
import { AuditOutboxRepository } from '@identity/audit-outbox/repositories/audit-outbox.repository';
import { AuditOutboxPublisher } from '@identity/audit-outbox/services/audit-outbox.publisher';
import { AuditOutboxService } from '@identity/audit-outbox/services/audit-outbox.service';

@Module({
  imports: [
    MongooseModule.forFeature([AuditOutboxDestination, UserDestination]),
  ],
  providers: [
    AuditReceiptConsumer,
    AuditOutboxRepository,
    AuditOutboxService,
    AuditOutboxPublisher,
  ],
  exports: [AuditOutboxService],
})
export class AuditOutboxModule {}

import { Injectable } from '@nestjs/common';

import type { AuditReceiptDto } from '@common/interfaces/kafka/audit-events.dto';
import { KafkaEvent, type KafkaMessageContext } from '@common/kafka';
import { auditReceipt } from '@common/audit-delivery/topics';

import { AuditOutboxRepository } from '@identity/audit-outbox/repositories/audit-outbox.repository';

@Injectable()
export class AuditReceiptConsumer {
  constructor(private readonly repository: AuditOutboxRepository) {}

  @KafkaEvent(auditReceipt)
  receive(receipt: AuditReceiptDto, context: KafkaMessageContext) {
    return this.repository.accept('identity', receipt, context);
  }
}

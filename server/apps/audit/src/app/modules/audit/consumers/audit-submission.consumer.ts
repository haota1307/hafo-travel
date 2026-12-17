import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';

import type {
  AuditReceiptDto,
  AuditSubmissionDto,
} from '@common/interfaces/kafka/audit-events.dto';
import {
  KafkaEvent,
  type KafkaMessageContext,
  KafkaService,
  KafkaRetryableError,
} from '@common/kafka';
import { auditDigest } from '@common/audit-delivery/delivery';
import { auditReceipt, auditSubmitted } from '@common/audit-delivery/topics';

import { AuditService } from '@audit/services/audit.service';

@Injectable()
export class AuditSubmissionConsumer {
  constructor(
    private readonly service: AuditService,
    private readonly kafka: KafkaService,
  ) {}

  @KafkaEvent(auditSubmitted)
  async receive(
    { event }: AuditSubmissionDto,
    { key, metadata }: KafkaMessageContext,
  ) {
    let result: AuditReceiptDto['result'] = 'stored';

    try {
      if (
        metadata.source !== event.source ||
        metadata.messageId !== event.eventId ||
        metadata.processId !== event.processId ||
        key !== event.target?.id
      ) {
        throw new BadRequestException('Inconsistent audit metadata');
      }

      await this.service.appendAuditEvent(event);
    } catch (error) {
      if (error instanceof ConflictException) {
        result = 'conflict';
      } else if (error instanceof BadRequestException) {
        result = 'invalid';
      } else {
        throw new KafkaRetryableError('Audit storage unavailable');
      }
    }

    await this.kafka.publish(
      auditReceipt,
      {
        source: metadata.source,
        eventId: metadata.messageId,
        digest: auditDigest(event),
        result,
      },
      { key, processId: metadata.processId, causationId: metadata.messageId },
    );
  }
}

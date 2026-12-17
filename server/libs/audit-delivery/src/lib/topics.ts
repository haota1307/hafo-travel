import {
  AuditReceiptDto,
  AuditSubmissionDto,
} from '@common/interfaces/kafka/audit-events.dto';
import { defineKafkaTopic } from '@common/kafka';

export const auditSubmitted = defineKafkaTopic(
  'audit.event.submitted.v1',
  'event',
  AuditSubmissionDto,
);

export const auditReceipt = defineKafkaTopic(
  'audit.event.receipt.v1',
  'event',
  AuditReceiptDto,
);

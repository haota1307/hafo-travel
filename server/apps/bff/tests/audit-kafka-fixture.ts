import {
  AuditSubmissionDto,
  AuditReceiptDto,
} from '@common/interfaces/kafka/audit-events.dto';
import { defineKafkaTopic, KafkaModule } from '@common/kafka';
import { KafkaFixture } from '@common/kafka-test/kafka-fixture';

export const auditKafka = new KafkaFixture();

export const topics = {
  auditSubmitted: defineKafkaTopic(
    auditKafka.topic('submitted'),
    'event',
    AuditSubmissionDto,
  ),
  auditReceipt: defineKafkaTopic(
    auditKafka.topic('receipt'),
    'event',
    AuditReceiptDto,
  ),
};

export async function createAuditTopics(retentionMs?: number) {
  const config = retentionMs
    ? [
        { name: 'retention.ms', value: String(retentionMs) },
        { name: 'segment.ms', value: String(retentionMs) },
      ]
    : undefined;

  await auditKafka.createTopic(topics.auditSubmitted, 1, config);
  await auditKafka.createTopic(topics.auditReceipt);
}

export function auditKafkaModule(clientId: string, enabled = true) {
  return KafkaModule.forRoot(
    auditKafka.options({
      enabled,
      clientId,
      groupId: auditKafka.groupId(clientId),
      startPosition: 'EARLIEST',
    }),
  );
}

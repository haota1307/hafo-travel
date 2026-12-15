import type { KafkaMessage } from 'kafkajs';

import { kafkaDeadLetterTopic } from './kafka-dead-letter';
import { parseKafkaEnvelope } from './kafka-message';
import { getKafkaTopic } from './kafka-topic';

export interface KafkaReplayLocation {
  topic: string;
  partition: number;
  offset: string;
}

export function kafkaReplaySuffix(groupId: string): string {
  return `.${groupId}.replay`;
}

export function kafkaReplayTopic(topic: string, groupId: string): string {
  return topic + kafkaReplaySuffix(groupId);
}

function isKafkaPartition(partition: unknown): partition is number {
  return (
    typeof partition === 'number' &&
    Number.isInteger(partition) &&
    partition >= 0 &&
    partition <= 2147483647
  );
}

function isKafkaOffset(offset: unknown): offset is string {
  return (
    typeof offset === 'string' &&
    offset === offset.trim() &&
    /^(0|[1-9]\d{0,18})$/.test(offset) &&
    BigInt(offset) <= 9223372036854775807n
  );
}

export function isKafkaReplayLocation(location: KafkaReplayLocation): boolean {
  return (
    typeof location?.topic === 'string' &&
    location.topic === location.topic.trim() &&
    /^[a-zA-Z0-9._-]{1,245}\.dlt$/.test(location.topic) &&
    isKafkaPartition(location.partition) &&
    isKafkaOffset(location.offset)
  );
}

function decodeReplayBytes(encoded: unknown): Buffer | null {
  if (encoded === null) {
    return null;
  }

  if (typeof encoded !== 'string') {
    throw new Error('Invalid Kafka dead letter bytes');
  }

  const decoded = Buffer.from(encoded, 'base64');

  if (decoded.toString('base64') !== encoded) {
    throw new Error('Invalid Kafka dead letter bytes');
  }

  return decoded;
}

export function decodeKafkaReplayRecord(
  message: KafkaMessage,
  deadLetterTopic: string,
) {
  const record = parseKafkaEnvelope(message.value);
  const { topic, groupId, partition, offset, messageId, processId } = record;

  if (
    typeof topic !== 'string' ||
    typeof groupId !== 'string' ||
    !groupId ||
    !isKafkaPartition(partition) ||
    !isKafkaOffset(offset)
  ) {
    throw new Error('Invalid Kafka dead letter source');
  }

  const suffix = kafkaReplaySuffix(groupId);
  const businessTopic = topic.endsWith(suffix)
    ? topic.slice(0, -suffix.length)
    : topic;
  const replayTopic = kafkaReplayTopic(businessTopic, groupId);

  if (
    kafkaDeadLetterTopic(businessTopic, groupId) !== deadLetterTopic ||
    replayTopic.length > 249
  ) {
    throw new Error('Invalid Kafka dead letter source');
  }

  const { recipientGroupId } = getKafkaTopic(businessTopic);
  const key = decodeReplayBytes(record['key']);
  const value = decodeReplayBytes(record['value']);

  if (
    (recipientGroupId !== undefined && recipientGroupId !== groupId) ||
    (key ? !message.key?.equals(key) : message.key !== null)
  ) {
    throw new Error('Kafka dead letter does not match its source');
  }

  return {
    source: { topic, partition, offset },
    replayTopic,
    groupId,
    messageId: typeof messageId === 'string' ? messageId : undefined,
    processId: typeof processId === 'string' ? processId : undefined,
    invalidMessage: record['errorCode'] === 'INVALID_MESSAGE',
    key,
    value,
  };
}

import { isUtf8 } from 'node:buffer';
import { TextDecoder } from 'node:util';

import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import {
  KafkaEnvelopeDto,
  type KafkaMessageMetadata,
} from '@common/interfaces/kafka/kafka-envelope.dto';

import { getKafkaTopic } from './kafka-topic';

const utf8 = new TextDecoder('utf-8', { fatal: true });

export interface KafkaMessageContext {
  topic: string;
  partition: number;
  offset: string;
  key: string;
  metadata: KafkaMessageMetadata;
  signal: AbortSignal;
}

export type KafkaRecordContext = Omit<
  KafkaMessageContext,
  'metadata' | 'key' | 'signal'
> & {
  key: Buffer | null;
};

export class KafkaMessageValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'KafkaMessageValidationError';
  }
}

export function assertKafkaKey(key: unknown): asserts key is string {
  if (typeof key !== 'string' || !key.trim()) {
    throw new KafkaMessageValidationError('Kafka message key is required');
  }
}

export function decodeKafkaKey(value: Buffer | null): string {
  if (value !== null && !isUtf8(value)) {
    throw new KafkaMessageValidationError(
      'Kafka message key must be valid UTF-8',
    );
  }

  const key = value?.toString('utf8');

  assertKafkaKey(key);

  return key;
}

export async function encodeKafkaMessage(
  topic: string,
  payload: unknown,
  metadata: KafkaMessageMetadata,
): Promise<string> {
  let encoded: string;

  try {
    encoded = JSON.stringify({ ...metadata, payload });
  } catch {
    throw new KafkaMessageValidationError(
      'Kafka message must be JSON serializable',
    );
  }

  await decodeKafkaMessage(encoded, topic);

  return encoded;
}

export function parseKafkaEnvelope(
  value: string | Buffer | null,
): Record<string, unknown> {
  if (value === null) {
    throw new KafkaMessageValidationError('Kafka message value is required');
  }

  let raw: unknown;

  try {
    raw = JSON.parse(typeof value === 'string' ? value : utf8.decode(value));
  } catch {
    throw new KafkaMessageValidationError('Kafka message is not valid JSON');
  }

  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new KafkaMessageValidationError('Invalid Kafka message envelope');
  }

  return raw as Record<string, unknown>;
}

export async function decodeKafkaMessage(
  value: string | Buffer | null,
  topic: string,
): Promise<KafkaEnvelopeDto> {
  const raw = parseKafkaEnvelope(value);
  const contract = getKafkaTopic(topic);
  let envelope: KafkaEnvelopeDto;

  try {
    envelope = plainToInstance(KafkaEnvelopeDto, raw);
  } catch {
    throw new KafkaMessageValidationError('Invalid Kafka message envelope');
  }

  if ((await validate(envelope)).length > 0) {
    throw new KafkaMessageValidationError('Invalid Kafka message envelope');
  }

  if (
    envelope.type !== contract.type ||
    envelope.version !== contract.version
  ) {
    throw new KafkaMessageValidationError(
      'Kafka message type or version does not match its topic',
    );
  }

  try {
    const payload = plainToInstance(contract.dto, envelope.payload);

    if ((await validate(payload)).length === 0) {
      return { ...envelope, payload };
    }
  } catch {
    throw new KafkaMessageValidationError('Invalid Kafka message payload');
  }

  throw new KafkaMessageValidationError('Invalid Kafka message payload');
}

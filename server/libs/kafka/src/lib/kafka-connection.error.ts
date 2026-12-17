import {
  KafkaJSError,
  KafkaJSGroupCoordinatorNotFound,
  KafkaJSProtocolError,
} from 'kafkajs';

import {
  classifyKafkaSecurityError,
  type KafkaSecurityError,
} from './kafka-security.error';

export type KafkaFailureKind =
  | 'unavailable'
  | 'missing-topic'
  | 'configuration'
  | KafkaSecurityError['kind'];

const KafkaConnectionMessages = {
  unavailable: 'Kafka broker is unavailable',
  'missing-topic': 'Kafka topic is missing',
  configuration: 'Kafka connection configuration was rejected',
} as const;

export class KafkaConnectionError extends Error {
  constructor(readonly kind: keyof typeof KafkaConnectionMessages) {
    super(KafkaConnectionMessages[kind]);
    this.name = 'KafkaConnectionError';
  }
}

export type KafkaConnectionFailure = KafkaConnectionError | KafkaSecurityError;

export function kafkaConnectionFailure(error: unknown): KafkaConnectionFailure {
  if (error instanceof KafkaConnectionError) {
    return error;
  }

  const securityError = classifyKafkaSecurityError(error);

  if (securityError) {
    return securityError;
  }

  if (error instanceof KafkaJSError && error.cause && error.cause !== error) {
    return kafkaConnectionFailure(error.cause);
  }

  if (
    error instanceof KafkaJSProtocolError &&
    error.type === 'UNKNOWN_TOPIC_OR_PARTITION'
  ) {
    return new KafkaConnectionError('missing-topic');
  }

  if (
    error instanceof KafkaJSGroupCoordinatorNotFound ||
    (error instanceof KafkaJSError && error.retriable)
  ) {
    return new KafkaConnectionError('unavailable');
  }

  return new KafkaConnectionError('configuration');
}

export function isRecoverableKafkaFailure(
  failure: KafkaConnectionFailure,
): boolean {
  return failure.kind === 'unavailable' || failure.kind === 'missing-topic';
}

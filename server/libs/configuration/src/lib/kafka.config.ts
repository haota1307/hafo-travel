import type { KafkaConfig, SASLOptions } from 'kafkajs';

export const KAFKA_CONFIG = Symbol('KAFKA_CONFIG');

const kafkaSaslMechanisms = [
  'plain',
  'scram-sha-256',
  'scram-sha-512',
] as const;

export const KAFKA_SASL_MECHANISM_ERROR =
  'Kafka SASL mechanism must be PLAIN, SCRAM-SHA-256 or SCRAM-SHA-512';

export function isKafkaSaslMechanism(
  value: unknown,
): value is (typeof kafkaSaslMechanisms)[number] {
  return kafkaSaslMechanisms.some((mechanism) => mechanism === value);
}

export class KafkaConfiguration {
  enabled: boolean;
  required: boolean;
  brokers: string[];
  clientId: string;
  groupId?: string;
  mode: 'PRODUCER' | 'CONSUMER' | 'BOTH';
  connectionTimeout: number;
  requestTimeout: number;
  authenticationTimeout: number;
  ssl?: KafkaConfig['ssl'];
  sasl?: KafkaConfig['sasl'];
  retry: { retries: number; initialRetryTime: number; maxRetryTime: number };

  constructor(data: Partial<KafkaConfiguration> & { clientId: string }) {
    this.enabled = data.enabled ?? process.env['KAFKA_ENABLED'] === 'true';
    this.required = data.required ?? process.env['KAFKA_REQUIRED'] === 'true';
    this.brokers =
      data.brokers ??
      (process.env['KAFKA_BROKERS'] ?? 'localhost:9092')
        .split(',')
        .map((broker) => broker.trim());
    this.clientId = data.clientId;
    this.groupId = data.groupId;
    this.mode =
      data.mode ??
      (process.env['KAFKA_MODE'] as KafkaConfiguration['mode']) ??
      'BOTH';
    this.connectionTimeout = kafkaTimeout(
      'KAFKA_CONNECTION_TIMEOUT',
      1000,
      data.connectionTimeout,
    );
    this.requestTimeout = kafkaTimeout(
      'KAFKA_REQUEST_TIMEOUT',
      30_000,
      data.requestTimeout,
    );
    this.authenticationTimeout = kafkaTimeout(
      'KAFKA_AUTHENTICATION_TIMEOUT',
      10_000,
      data.authenticationTimeout,
    );
    this.retry = data.retry ?? readKafkaRetry();

    if (this.enabled) {
      this.ssl = data.ssl ?? readKafkaTls();
      this.sasl = data.sasl ?? readKafkaSasl();
    }
  }
}

function kafkaTimeout(name: string, fallback: number, override?: number) {
  const milliseconds = override ?? Number(process.env[name] || fallback);

  if (!Number.isSafeInteger(milliseconds) || milliseconds < 1) {
    throw new Error(
      `${name} must be an integer between 1 and ${Number.MAX_SAFE_INTEGER}`,
    );
  }

  return milliseconds;
}

function readKafkaRetry() {
  const retries = Number(process.env['KAFKA_RETRIES'] || 5);

  if (!Number.isSafeInteger(retries) || retries < 0) {
    throw new Error(
      `KAFKA_RETRIES must be an integer between 0 and ${Number.MAX_SAFE_INTEGER}`,
    );
  }

  return {
    retries,
    initialRetryTime: kafkaTimeout('KAFKA_INITIAL_RETRY_TIME', 300),
    maxRetryTime: kafkaTimeout('KAFKA_MAX_RETRY_TIME', 30_000),
  };
}

function readKafkaTls(): KafkaConfig['ssl'] {
  const enabled = process.env['KAFKA_TLS_ENABLED'] || 'false';
  const ca = process.env['KAFKA_TLS_CA'];

  if (enabled !== 'true' && enabled !== 'false') {
    throw new Error('KAFKA_TLS_ENABLED must be true or false');
  }

  if (ca && enabled !== 'true') {
    throw new Error('KAFKA_TLS_CA requires TLS');
  }

  return ca ? { ca: ca.replaceAll('\\n', '\n') } : enabled === 'true';
}

function readKafkaSasl(): KafkaConfig['sasl'] {
  const mechanism = process.env['KAFKA_SASL_MECHANISM']?.trim().toLowerCase();
  const username = process.env['KAFKA_SASL_USERNAME'] ?? '';
  const password = process.env['KAFKA_SASL_PASSWORD'] ?? '';

  if (!mechanism && !username && !password) {
    return undefined;
  }

  if (!isKafkaSaslMechanism(mechanism)) {
    throw new Error(KAFKA_SASL_MECHANISM_ERROR);
  }

  return { mechanism, username, password } as SASLOptions;
}

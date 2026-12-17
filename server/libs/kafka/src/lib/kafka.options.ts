import { type KafkaConfig, logLevel } from 'kafkajs';
import type { FactoryProvider, ModuleMetadata } from '@nestjs/common';

import {
  isKafkaSaslMechanism,
  KAFKA_SASL_MECHANISM_ERROR,
} from '@common/configuration/kafka.config';

export const KAFKA_OPTIONS = Symbol('KAFKA_OPTIONS');

export interface KafkaModuleOptions extends KafkaConfig {
  clientId: string;
  groupId?: string;
  enabled?: boolean;
  required?: boolean;
  mode?: 'PRODUCER' | 'CONSUMER' | 'BOTH';
  startPosition?: 'EARLIEST' | 'LATEST';
  consumeReplay?: boolean;
  shutdownTimeoutMs?: number;
}

export interface KafkaModuleAsyncOptions extends Pick<
  ModuleMetadata,
  'imports'
> {
  inject?: FactoryProvider['inject'];
  useFactory: FactoryProvider<KafkaModuleOptions>['useFactory'];
}

export function kafkaClientConfig(options: KafkaModuleOptions): KafkaConfig {
  const enabled = options.enabled !== false;

  return {
    ...options,
    brokers: enabled ? options.brokers : ['localhost:9092'],
    ssl:
      enabled && options.ssl
        ? {
            ...(typeof options.ssl === 'object' ? options.ssl : {}),
            rejectUnauthorized: true,
          }
        : false,
    sasl: enabled && options.sasl ? { ...options.sasl } : undefined,
    retry: { retries: 5, ...options.retry },
    logLevel: logLevel.NOTHING,
    logCreator: () => () => undefined,
  };
}

export function validateKafkaOptions(
  options: KafkaModuleOptions,
): KafkaModuleOptions {
  if (options.enabled === false) {
    return options;
  }

  if (!options.clientId?.trim()) {
    throw new Error('Kafka clientId is required');
  }

  if (options.required !== undefined && typeof options.required !== 'boolean') {
    throw new Error('Kafka required must be a boolean');
  }

  if (
    options.consumeReplay !== undefined &&
    typeof options.consumeReplay !== 'boolean'
  ) {
    throw new Error('Kafka consumeReplay must be a boolean');
  }

  if (
    !Array.isArray(options.brokers) ||
    options.brokers.length === 0 ||
    options.brokers.some((broker) => {
      const match =
        typeof broker === 'string' &&
        /^(?:\[[0-9a-fA-F:]+\]|[a-zA-Z0-9.-]+):(\d+)$/.exec(broker);

      return !match || Number(match[1]) < 1 || Number(match[1]) > 65535;
    })
  ) {
    throw new Error('Kafka brokers must contain valid host:port addresses');
  }

  if (
    options.mode &&
    !['PRODUCER', 'CONSUMER', 'BOTH'].includes(options.mode)
  ) {
    throw new Error('Kafka mode must be PRODUCER, CONSUMER or BOTH');
  }

  if (options.mode !== 'PRODUCER' && !options.groupId?.trim()) {
    throw new Error('Kafka groupId is required when consuming');
  }

  if (
    options.startPosition !== undefined &&
    !['EARLIEST', 'LATEST'].includes(options.startPosition)
  ) {
    throw new Error('Kafka startPosition must be EARLIEST or LATEST');
  }

  validateKafkaSecurity(options);

  for (const [name, value] of Object.entries({
    shutdownTimeoutMs: options.shutdownTimeoutMs,
    connectionTimeout: options.connectionTimeout,
    authenticationTimeout: options.authenticationTimeout,
    requestTimeout: options.requestTimeout,
    retries: options.retry?.retries,
    initialRetryTime: options.retry?.initialRetryTime,
    maxRetryTime: options.retry?.maxRetryTime,
  })) {
    if (
      value !== undefined &&
      (!Number.isFinite(value) ||
        value < 0 ||
        (name !== 'retries' && value === 0))
    ) {
      throw new Error(`Kafka ${name} is invalid`);
    }
  }

  return options;
}

function validateKafkaSecurity({ ssl, sasl }: KafkaModuleOptions): void {
  if (
    ssl !== undefined &&
    typeof ssl !== 'boolean' &&
    (ssl === null || typeof ssl !== 'object' || Array.isArray(ssl))
  ) {
    throw new Error('Kafka TLS must be a boolean or a TLS configuration');
  }

  if (typeof ssl === 'object' && ssl?.rejectUnauthorized === false) {
    throw new Error('Kafka TLS requires certificate verification');
  }

  if (sasl === undefined) {
    return;
  }

  if (
    !sasl ||
    typeof sasl !== 'object' ||
    'authenticationProvider' in sasl ||
    !isKafkaSaslMechanism(sasl.mechanism)
  ) {
    throw new Error(KAFKA_SASL_MECHANISM_ERROR);
  }

  if (
    !('username' in sasl) ||
    typeof sasl.username !== 'string' ||
    !sasl.username.trim() ||
    !('password' in sasl) ||
    typeof sasl.password !== 'string' ||
    !sasl.password.trim()
  ) {
    throw new Error('Kafka SASL requires a username and password');
  }

  if (sasl.mechanism === 'plain' && !ssl) {
    throw new Error('Kafka SASL PLAIN requires TLS');
  }
}

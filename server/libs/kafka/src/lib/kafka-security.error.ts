import {
  KafkaJSConnectionError,
  KafkaJSNumberOfRetriesExceeded,
  KafkaJSProtocolError,
  KafkaJSSASLAuthenticationError,
} from 'kafkajs';

export class KafkaSecurityError extends Error {
  constructor(readonly kind: 'authentication' | 'tls') {
    super(
      kind === 'authentication'
        ? 'Kafka authentication failed'
        : 'Kafka TLS handshake failed',
    );
    this.name = 'KafkaSecurityError';
  }
}

export function classifyKafkaSecurityError(
  error: unknown,
): KafkaSecurityError | undefined {
  if (error instanceof KafkaSecurityError) {
    return error;
  }

  if (error instanceof KafkaJSNumberOfRetriesExceeded) {
    return classifyKafkaSecurityError(error.cause);
  }

  if (
    error instanceof KafkaJSSASLAuthenticationError ||
    (error instanceof KafkaJSProtocolError &&
      [
        'ILLEGAL_SASL_STATE',
        'SASL_AUTHENTICATION_FAILED',
        'UNSUPPORTED_SASL_MECHANISM',
      ].includes(error.type))
  ) {
    return new KafkaSecurityError('authentication');
  }

  const code =
    error instanceof KafkaJSConnectionError && 'code' in error
      ? error.code
      : undefined;

  if (
    typeof code === 'string' &&
    (['ERR_TLS_', 'ERR_SSL_', 'ERR_OSSL_PEM_', 'CERT_'].some((prefix) =>
      code.startsWith(prefix),
    ) ||
      [
        'DEPTH_ZERO_SELF_SIGNED_CERT',
        'SELF_SIGNED_CERT_IN_CHAIN',
        'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
        'UNABLE_TO_GET_ISSUER_CERT',
        'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
      ].includes(code))
  ) {
    return new KafkaSecurityError('tls');
  }

  return undefined;
}

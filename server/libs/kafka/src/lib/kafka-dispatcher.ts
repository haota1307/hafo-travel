import type { KafkaFailurePolicy } from './kafka-handler.decorator';
import {
  KafkaNonRetryableError,
  KafkaRetryableError,
  KafkaUnknownOutcomeError,
} from './kafka-handler.error';
import type { KafkaHandlerRegistration } from './kafka-handler.registry';
import {
  decodeKafkaKey,
  decodeKafkaMessage,
  type KafkaMessageContext,
  KafkaMessageValidationError,
  type KafkaRecordContext,
} from './kafka-message';
import { kafkaProcessContext } from './kafka-process-context';
import { kafkaRetryDelay } from './kafka-retry';

export interface KafkaDispatchFailure {
  status: 'failed';
  failurePolicy: KafkaFailurePolicy;
  attempts: number;
  errorCode:
    | 'INVALID_MESSAGE'
    | 'RETRIES_EXHAUSTED'
    | 'NON_RETRYABLE_ERROR'
    | 'UNKNOWN_OUTCOME'
    | 'UNCLASSIFIED_ERROR';
  metadata?: KafkaMessageContext['metadata'];
}

type KafkaDispatchResult =
  | KafkaDispatchFailure
  | {
      status: 'retry';
      delayMs: number;
      metadata: KafkaMessageContext['metadata'];
    }
  | { status: 'processed'; metadata: KafkaMessageContext['metadata'] }
  | { status: 'interrupted' };

function handlerErrorCode(error: unknown): KafkaDispatchFailure['errorCode'] {
  if (error instanceof KafkaRetryableError) {
    return 'RETRIES_EXHAUSTED';
  }

  if (error instanceof KafkaNonRetryableError) {
    return 'NON_RETRYABLE_ERROR';
  }

  if (error instanceof KafkaUnknownOutcomeError) {
    return 'UNKNOWN_OUTCOME';
  }

  return 'UNCLASSIFIED_ERROR';
}

export async function dispatchKafkaMessage(
  { handle, retry, failurePolicy, topic }: KafkaHandlerRegistration,
  value: Buffer | null,
  context: KafkaRecordContext,
  attempt: number,
  isActive: () => boolean,
  signal: AbortSignal,
): Promise<KafkaDispatchResult> {
  const { key: rawKey } = context;

  let key: string;
  let payload: unknown;
  let metadata: KafkaMessageContext['metadata'];

  try {
    key = decodeKafkaKey(rawKey);

    const { payload: decodedPayload, ...decodedMetadata } =
      await decodeKafkaMessage(value, topic);

    payload = decodedPayload;
    metadata = decodedMetadata;
  } catch (error) {
    if (!(error instanceof KafkaMessageValidationError)) {
      throw error;
    }

    return {
      status: 'failed',
      failurePolicy,
      attempts: 0,
      errorCode: 'INVALID_MESSAGE',
    };
  }

  if (!isActive()) {
    return { status: 'interrupted' };
  }

  try {
    await kafkaProcessContext.run(metadata.processId, () =>
      handle(payload, {
        ...context,
        key,
        metadata: { ...metadata },
        signal,
      }),
    );

    return { status: 'processed', metadata };
  } catch (error) {
    if (error instanceof KafkaRetryableError && attempt < retry.maxAttempts) {
      return {
        status: 'retry',
        delayMs: kafkaRetryDelay(retry, attempt),
        metadata,
      };
    }

    return {
      status: 'failed',
      failurePolicy,
      attempts: attempt,
      errorCode: handlerErrorCode(error),
      metadata,
    };
  }
}

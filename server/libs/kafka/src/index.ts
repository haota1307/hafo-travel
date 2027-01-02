export * from './lib/knowledge';
export { adjustPayment, paymentAdjusted } from './lib/payment-adjustment';
export {
  KafkaCommand,
  KafkaEvent,
  type KafkaFailurePolicy,
  type KafkaHandlerOptions,
} from './lib/kafka-handler.decorator';
export {
  KafkaNonRetryableError,
  KafkaRetryableError,
  KafkaUnknownOutcomeError,
} from './lib/kafka-handler.error';
export {
  KafkaMessageValidationError,
  type KafkaMessageContext,
} from './lib/kafka-message';
export {
  defineKafkaTopic,
  type KafkaTopic,
  type KafkaTopicKind,
} from './lib/kafka-topic';
export { KafkaModule } from './lib/kafka.module';
export type {
  KafkaModuleOptions,
  KafkaModuleAsyncOptions,
} from './lib/kafka.options';
export type { KafkaRetryOptions } from './lib/kafka-retry';
export type { KafkaReplayLocation } from './lib/kafka-replay-record';
export {
  KafkaReplayService,
  KafkaReplayError,
  type KafkaReplayReceipt,
} from './lib/kafka-replay.service';
export { KafkaService, type KafkaPublishOptions } from './lib/kafka.service';
export {
  KafkaConnectionError,
  type KafkaFailureKind,
} from './lib/kafka-connection.error';
export {
  KafkaHealthService,
  type KafkaHealthCheck,
  type KafkaHealthStatus,
} from './lib/kafka-health.service';

export * from './lib/email';

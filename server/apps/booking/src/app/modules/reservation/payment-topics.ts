import {
  PaymentCancelledDto,
  PaymentExpiredDto,
  PaymentReconciledDto,
  PaymentReconciliationRequiredDto,
  PaymentCancelledV2Dto,
  PaymentSucceededDto,
  RefundChangedDto,
} from '@common/interfaces/kafka/payment-events.dto';
import { defineKafkaTopic } from '@common/kafka';

export const succeeded = defineKafkaTopic(
  'payment.event.succeeded.v1',
  'event',
  PaymentSucceededDto,
);

export const expired = defineKafkaTopic(
  'payment.event.expired.v1',
  'event',
  PaymentExpiredDto,
);

export const cancelled = defineKafkaTopic(
  'payment.event.cancelled.v1',
  'event',
  PaymentCancelledDto,
);

export const cancelledV2 = defineKafkaTopic(
  'payment.event.cancelled.v2',
  'event',
  PaymentCancelledV2Dto,
);

export const refundChanged = defineKafkaTopic(
  'payment.event.refund-changed.v1',
  'event',
  RefundChangedDto,
);

export const reconciliationRequired = defineKafkaTopic(
  'payment.event.reconciliation-required.v1',
  'event',
  PaymentReconciliationRequiredDto,
);

export const reconciled = defineKafkaTopic(
  'payment.event.reconciled.v1',
  'event',
  PaymentReconciledDto,
);

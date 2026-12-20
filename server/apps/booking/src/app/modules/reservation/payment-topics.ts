import {
  PaymentCancelledV2Dto,
  PaymentSucceededDto,
} from '@common/interfaces/kafka/payment-events.dto';
import { defineKafkaTopic } from '@common/kafka';

export const succeeded = defineKafkaTopic(
  'payment.event.succeeded.v1',
  'event',
  PaymentSucceededDto,
);

export const cancelledV2 = defineKafkaTopic(
  'payment.event.cancelled.v2',
  'event',
  PaymentCancelledV2Dto,
);

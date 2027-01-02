import {
  PaymentAdjustment,
  PaymentAdjustmentResult,
} from '@common/interfaces/kafka/payment-adjustment.dto';
import { defineKafkaTopic } from './kafka-topic';

export const adjustPayment = defineKafkaTopic(
  'payment.command.adjust-collections.v1',
  'command',
  PaymentAdjustment,
  'payment',
);

export const paymentAdjusted = defineKafkaTopic(
  'payment.event.collections-adjusted.v1',
  'event',
  PaymentAdjustmentResult,
);

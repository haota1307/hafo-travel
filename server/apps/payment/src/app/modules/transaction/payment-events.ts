import {
  PaymentCancelledDto,
  PaymentExpiredDto,
  PaymentReconciledDto,
  PaymentReconciliationRequiredDto,
  PaymentSucceededDto,
} from '@common/interfaces/kafka/payment-events.dto';
import { defineKafkaTopic } from '@common/kafka';

export class PaymentEvents {
  readonly succeeded;
  readonly cancelled;
  readonly expired;
  readonly reconciliationRequired;
  readonly reconciled;

  constructor(
    topic: (action: string) => string = (action) =>
      `payment.event.${action}.v1`,
  ) {
    this.succeeded = defineKafkaTopic(
      topic('succeeded'),
      'event',
      PaymentSucceededDto,
    );
    this.cancelled = defineKafkaTopic(
      topic('cancelled'),
      'event',
      PaymentCancelledDto,
    );
    this.expired = defineKafkaTopic(
      topic('expired'),
      'event',
      PaymentExpiredDto,
    );
    this.reconciled = defineKafkaTopic(
      topic('reconciled'),
      'event',
      PaymentReconciledDto,
    );
    this.reconciliationRequired = defineKafkaTopic(
      topic('reconciliation-required'),
      'event',
      PaymentReconciliationRequiredDto,
    );
  }
}

import {
  PaymentCancelledDto,
  PaymentCancelledV2Dto,
  PaymentExpiredDto,
  PaymentReconciledDto,
  PaymentReconciliationRequiredDto,
  PaymentSucceededDto,
  RefundChangedDto,
} from '@common/interfaces/kafka/payment-events.dto';
import { defineKafkaTopic } from '@common/kafka';

export class PaymentEvents {
  readonly succeeded;
  readonly cancelled;
  readonly cancelledV2;
  readonly expired;
  readonly reconciliationRequired;
  readonly reconciled;
  readonly refundChanged;

  constructor(
    topic: (action: string, version?: number) => string = (
      action,
      version = 1,
    ) => `payment.event.${action}.v${version}`,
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
    this.cancelledV2 = defineKafkaTopic(
      topic('cancelled', 2),
      'event',
      PaymentCancelledV2Dto,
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
    this.refundChanged = defineKafkaTopic(
      topic('refund-changed'),
      'event',
      RefundChangedDto,
    );
    this.reconciliationRequired = defineKafkaTopic(
      topic('reconciliation-required'),
      'event',
      PaymentReconciliationRequiredDto,
    );
  }
}

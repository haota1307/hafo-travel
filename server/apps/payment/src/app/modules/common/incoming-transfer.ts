import type { IncomingTransferEntity } from '@common/entities/incoming-transfer.entity';

export type IncomingTransfer = Omit<
  IncomingTransferEntity,
  | 'id'
  | 'provider'
  | 'paymentId'
  | 'candidatePaymentId'
  | 'reconciliationReason'
  | 'reconciliation'
>;

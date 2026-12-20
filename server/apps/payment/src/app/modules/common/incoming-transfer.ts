import type { IncomingTransferEntity } from '@common/entities/incoming-transfer.entity';

export type IncomingTransfer = Omit<
  IncomingTransferEntity,
  | 'id'
  | 'provider'
  | 'note'
  | 'source'
  | 'paymentId'
  | 'candidatePaymentId'
  | 'reconciliationReason'
  | 'reconciliation'
> & {
  source: 'mock' | 'webhook' | 'history';
  providerTransactionId: string;
  bankCode: string;
  accountNumber: string;
  content: string;
};

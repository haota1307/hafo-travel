import type { PaymentTransaction } from '@common/interfaces/grpc/payment/v1/payment';
import type { IncomingTransferEntity } from '@common/entities/incoming-transfer.entity';

export function mapTransaction(
  transfer: IncomingTransferEntity,
): PaymentTransaction {
  return {
    transactionId: transfer.id,
    provider: transfer.provider,
    providerTransactionId: transfer.providerTransactionId,
    referenceCode: transfer.referenceCode ?? undefined,
    bankCode: transfer.bankCode,
    accountNumber: transfer.accountNumber,
    amount: transfer.amount,
    currency: 'VND',
    content: transfer.content,
    code: transfer.code ?? undefined,
    occurredAt: transfer.occurredAt.toISOString(),
    reconciliation: transfer.reconciliation ?? undefined,
    status: transfer.reconciliation
      ? 'RECONCILED'
      : transfer.reconciliationReason
        ? 'RECONCILIATION_REQUIRED'
        : 'MATCHED',
    paymentId: transfer.paymentId ?? undefined,
    candidatePaymentId: transfer.candidatePaymentId ?? undefined,
    reason: transfer.reconciliationReason ?? undefined,
  };
}

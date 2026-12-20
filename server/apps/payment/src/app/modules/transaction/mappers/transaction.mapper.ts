import type { PaymentTransaction } from '@common/interfaces/grpc/payment/v1/payment';
import type { IncomingTransferEntity } from '@common/entities/incoming-transfer.entity';
import type { PaymentEntity } from '@common/entities/payment.entity';

export function mapTransaction(
  transfer: IncomingTransferEntity & {
    payment?: Pick<
      PaymentEntity,
      | 'paymentCode'
      | 'referenceId'
      | 'bookingCode'
      | 'customerName'
      | 'method'
      | 'status'
      | 'createdBy'
    >;
  },
): PaymentTransaction {
  return {
    transactionId: transfer.id,
    method: transfer.payment?.method ?? 'transfer',
    cashVoided:
      transfer.source === 'cash'
        ? transfer.payment?.status === 'CANCELLED'
        : undefined,
    collectedBy:
      transfer.payment?.method === 'cash'
        ? transfer.payment.createdBy
        : undefined,
    note: transfer.note ?? undefined,
    provider: transfer.provider ?? '',
    providerTransactionId: transfer.providerTransactionId ?? '',
    referenceCode: transfer.referenceCode ?? undefined,
    bankCode: transfer.bankCode ?? '',
    accountNumber: transfer.accountNumber ?? '',
    amount: transfer.amount,
    currency: 'VND',
    content: transfer.content ?? '',
    code: transfer.code ?? undefined,
    occurredAt: transfer.occurredAt.toISOString(),
    reconciliation: transfer.reconciliation ?? undefined,
    status: transfer.reconciliation
      ? 'RECONCILED'
      : transfer.reconciliationReason
        ? 'RECONCILIATION_REQUIRED'
        : 'MATCHED',
    paymentId: transfer.paymentId ?? undefined,
    paymentCode: transfer.payment?.paymentCode,
    referenceId: transfer.payment?.referenceId,
    bookingCode: transfer.payment?.bookingCode ?? undefined,
    customerName: transfer.payment?.customerName ?? undefined,
    candidatePaymentId: transfer.candidatePaymentId ?? undefined,
    reason: transfer.reconciliationReason ?? undefined,
  };
}

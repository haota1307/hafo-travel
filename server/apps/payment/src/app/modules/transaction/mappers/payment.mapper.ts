import type { Payment } from '@common/interfaces/grpc/payment/v1/payment';
import type { PaymentStatusDto } from '@common/interfaces/kafka/payment-events.dto';
import type { PaymentEntity } from '@common/entities/payment.entity';

export function mapPayment(payment: PaymentEntity): Payment {
  return {
    paymentId: payment.id,
    referenceId: payment.referenceId,
    collectionId: payment.collectionId,
    paymentCode: payment.paymentCode,
    amount: payment.amount,
    currency: 'VND',
    status: payment.status,
    expiresAt: payment.expiresAt.toISOString(),
    bankTransfer: payment.bankTransfer,
  };
}

export function mapNextPaymentStatus(payment: PaymentEntity): PaymentStatusDto {
  return {
    paymentId: payment.id,
    referenceId: payment.referenceId,
    collectionId: payment.collectionId,
    amount: payment.amount,
    currency: 'VND',
    statusVersion: payment.statusVersion + 1,
  };
}

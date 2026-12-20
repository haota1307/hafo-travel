import type { Payment } from '@common/interfaces/grpc/payment/v1/payment';
import type { PaymentStatusDto } from '@common/interfaces/kafka/payment-events.dto';
import type { PaymentEntity } from '@common/entities/payment.entity';

export function mapPayment(payment: PaymentEntity, asOf?: Date): Payment {
  const expired =
    payment.status === 'PENDING' &&
    payment.expiresAt &&
    payment.expiresAt.getTime() <= (asOf?.getTime() ?? Date.now());

  return {
    paymentId: payment.id,
    referenceId: payment.referenceId,
    collectionId: payment.collectionId,
    paymentCode: payment.paymentCode,
    amount: payment.amount,
    currency: 'VND',
    status: asOf && expired ? 'EXPIRED' : payment.status,
    canReissue:
      payment.openRequest &&
      payment.expiresAt &&
      (payment.status === 'EXPIRED' ||
        payment.status === 'CANCELLED' ||
        expired)
        ? true
        : undefined,
    createdAt: payment.createdAt.toISOString(),
    description: payment.description,
    bookingCode: payment.bookingCode ?? undefined,
    customerName: payment.customerName ?? undefined,
    paymentType: payment.paymentType ?? undefined,
    method: payment.method,
    createdBy: payment.createdBy ?? undefined,
    expiresAt: payment.expiresAt?.toISOString() ?? '',
    bankTransfer: payment.bankTransfer ?? undefined,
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

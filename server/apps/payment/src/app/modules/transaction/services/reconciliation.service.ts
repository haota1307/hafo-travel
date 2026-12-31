import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isUUID } from 'class-validator';

import type { ReconcileTransactionRequest } from '@common/interfaces/grpc/payment/v1/payment';
import { getProcessId } from '@common/utils/string.util';

import type { ProviderConfiguration } from '@payment/config/provider.configuration';
import { IncomingTransferRepository } from '@payment/transaction/repositories/incoming-transfer.repository';
import { ReconciliationRepository } from '@payment/transaction/repositories/reconciliation.repository';

@Injectable()
export class ReconciliationService {
  constructor(
    private readonly reconciliations: ReconciliationRepository,
    private readonly transfers: IncomingTransferRepository,
    private readonly config: ConfigService,
  ) {}

  reconcile(
    {
      transactionId,
      actorUserId,
      reason,
      action,
      paymentId,
    }: ReconcileTransactionRequest,
    processId = getProcessId(),
  ) {
    if (
      !isUUID(transactionId) ||
      !actorUserId ||
      !actorUserId.trim() ||
      !reason ||
      !reason.trim() ||
      !(
        (action === 'RESOLVED' && paymentId === undefined) ||
        (action === 'CONFIRMED' && isUUID(paymentId))
      )
    ) {
      throw new BadRequestException('Dữ liệu đối soát không hợp lệ');
    }

    return this.reconciliations.withTransfer(
      transactionId,
      async (transaction, transfer) => {
        if (!transfer) {
          throw new NotFoundException('Không tìm thấy giao dịch');
        }
        if (
          (transfer.paymentId && action !== 'RESOLVED') ||
          transfer.reconciliation ||
          !transfer.reconciliationReason
        ) {
          throw new ConflictException('Giao dịch đã được xử lý');
        }

        let performedAt: string | undefined;

        if (paymentId) {
          const target = await this.reconciliations.lockPayment(
            transaction,
            paymentId,
          );

          if (!target) {
            throw new NotFoundException('Không tìm thấy yêu cầu thanh toán');
          }

          const { payment, paid } = target;
          const lateTransferForCancelledDeparture =
            payment.cancelledDepartureId &&
            transfer.candidatePaymentId === paymentId &&
            (payment.status === 'CANCELLED' || payment.status === 'EXPIRED');
          const { mode } =
            this.config.getOrThrow<ProviderConfiguration>('PROVIDER_CONFIG');

          if (
            paid ||
            payment.method !== 'transfer' ||
            !payment.bankTransfer ||
            (!lateTransferForCancelledDeparture &&
              ((payment.bookingCode && !payment.openRequest) ||
                payment.status !== 'PENDING' ||
                !payment.expiresAt ||
                payment.expiresAt.getTime() <= Date.now())) ||
            payment.amount !== transfer.amount ||
            transfer.bankCode !== payment.bankTransfer.bankCode ||
            transfer.accountNumber !== payment.bankTransfer.accountNumber ||
            transfer.provider !== (mode === 'mock' ? mode : `sepay:${mode}`)
          ) {
            throw new ConflictException(
              'Giao dịch không phù hợp hoặc yêu cầu đã kết thúc',
            );
          }

          performedAt = await this.transfers.confirm(
            transaction,
            payment,
            transactionId,
            processId,
            actorUserId,
            reason.trim(),
          );
        }

        await this.reconciliations.complete(
          transaction,
          {
            transactionId,
            action,
            paymentId: paymentId ?? transfer.paymentId ?? undefined,
          },
          actorUserId,
          reason.trim(),
          transfer.reconciliationReason,
          processId,
          performedAt,
        );
      },
    );
  }
}

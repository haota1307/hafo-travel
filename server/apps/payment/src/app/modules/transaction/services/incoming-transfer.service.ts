import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { In } from 'typeorm';

import { PaymentEntity } from '@common/entities/payment.entity';
import type { TransferReceipt } from '@common/interfaces/grpc/payment/v1/payment';
import type { ReconciliationReason } from '@common/interfaces/kafka/payment-events.dto';
import { getProcessId } from '@common/utils/string.util';

import type { IncomingTransfer } from '@payment/common/incoming-transfer';
import type { ProviderConfiguration } from '@payment/config/provider.configuration';
import { IncomingTransferRepository } from '@payment/transaction/repositories/incoming-transfer.repository';
import { enqueueTransactionAudit } from '@payment/transaction/repositories/payment-audit.repository';
import {
  lockPayment,
  isCollectionPaid,
} from '@payment/transaction/repositories/transaction.repository';

function resolvePaymentCode(
  { content, code }: IncomingTransfer,
  prefix: string,
  webhookCode?: string | null,
):
  | { paymentCode: string }
  | { reason: 'MISSING_CODE' | 'INVALID_CODE' | 'AMBIGUOUS_CODE' }
  | {
      reason: 'CONFLICTING_CODE';
      paymentCode: string;
      conflictingCodes: string[];
    } {
  const tokens = content.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const candidates = new Set<string>();

  for (const token of tokens) {
    if (
      token.length < prefix.length + 5 ||
      !token.toUpperCase().startsWith(prefix)
    ) {
      continue;
    }
    if (!/^[A-HJ-NP-Z2-9]{5}$/i.test(token.slice(prefix.length))) {
      return { reason: 'INVALID_CODE' };
    }

    candidates.add(token.toUpperCase());
  }

  const [paymentCode] = candidates;

  if (!paymentCode) {
    return { reason: 'MISSING_CODE' };
  }
  if (candidates.size > 1) {
    return { reason: 'AMBIGUOUS_CODE' };
  }

  const conflictingCodes = [code, webhookCode].filter(
    (candidate): candidate is string =>
      !!candidate && candidate.toUpperCase() !== paymentCode,
  );

  if (conflictingCodes.length) {
    return { reason: 'CONFLICTING_CODE', paymentCode, conflictingCodes };
  }

  return { paymentCode };
}

function reconciliationReason(
  payment: PaymentEntity,
  transfer: IncomingTransfer,
): ReconciliationReason | null {
  if (payment.status === 'SUCCEEDED') {
    return 'ALREADY_PAID';
  }
  if (payment.status === 'CANCELLED') {
    return 'CANCELLED';
  }
  if (!payment.expiresAt || transfer.occurredAt > payment.expiresAt) {
    return 'EXPIRED';
  }
  if (
    payment.bankTransfer?.bankCode !== transfer.bankCode ||
    payment.bankTransfer.accountNumber !== transfer.accountNumber
  ) {
    return 'ACCOUNT_MISMATCH';
  }
  if (transfer.amount !== payment.amount) {
    return transfer.amount < payment.amount ? 'UNDERPAID' : 'OVERPAID';
  }

  return null;
}

@Injectable()
export class IncomingTransferService {
  constructor(
    private readonly transfers: IncomingTransferRepository,
    private readonly config: ConfigService,
  ) {}

  receive(
    input: IncomingTransfer,
    processId = getProcessId(),
    webhookCode?: string | null,
    actorUserId?: string,
  ): Promise<TransferReceipt> {
    const { mode, bankCode, accountNumber, codePrefix } =
      this.config.getOrThrow<ProviderConfiguration>('PROVIDER_CONFIG');

    if ((mode === 'mock') !== (input.source === 'mock')) {
      throw new ForbiddenException('Transfer source is disabled');
    }
    if (
      !input.providerTransactionId.trim() ||
      input.bankCode !== bankCode ||
      input.accountNumber !== accountNumber ||
      !Number.isSafeInteger(input.amount) ||
      input.amount <= 0 ||
      !Number.isFinite(input.occurredAt.getTime())
    ) {
      throw new BadRequestException('Invalid incoming transfer');
    }

    const match = resolvePaymentCode(input, codePrefix, webhookCode);
    const conflicts = 'conflictingCodes' in match ? match.conflictingCodes : [];
    const [conflictingCode] = conflicts;
    const transfer = {
      ...input,
      code: conflictingCode ?? input.code,
      id: randomUUID(),
      provider: mode === 'mock' ? mode : `sepay:${mode}`,
    };

    return this.transfers.record(
      transfer,
      { conflictingCode, processId, actorUserId },
      async (transaction) => {
        const payment =
          'paymentCode' in match
            ? await lockPayment(transaction, { paymentCode: match.paymentCode })
            : null;

        if ('conflictingCodes' in match) {
          const otherPayments = payment?.bookingCode
            ? await transaction.find(PaymentEntity, {
                where: {
                  paymentCode: In(conflicts.map((code) => code.toUpperCase())),
                },
                select: { referenceId: true },
              })
            : [];
          const candidate =
            payment?.bookingCode &&
            otherPayments.every(
              (other) => other.referenceId === payment.referenceId,
            )
              ? payment.id
              : undefined;

          return this.transfers.requireReconciliation(
            transaction,
            transfer,
            match.reason,
            processId,
            candidate,
            actorUserId,
          );
        }

        if (!payment) {
          const reason = 'reason' in match ? match.reason : 'UNKNOWN_CODE';

          return this.transfers.requireReconciliation(
            transaction,
            transfer,
            reason,
            processId,
            undefined,
            actorUserId,
          );
        }

        const alreadyPaid =
          payment.status === 'EXPIRED' &&
          (await isCollectionPaid(transaction, payment.collectionId));
        const closed =
          payment.bookingCode &&
          payment.status === 'EXPIRED' &&
          !payment.openRequest &&
          !(await transaction.existsBy(PaymentEntity, {
            collectionId: payment.collectionId,
            openRequest: true,
          }));
        const reason = alreadyPaid
          ? 'ALREADY_PAID'
          : closed
            ? 'CANCELLED'
            : reconciliationReason(payment, transfer);

        if (reason) {
          return this.transfers.requireReconciliation(
            transaction,
            transfer,
            reason,
            processId,
            payment.id,
            actorUserId,
          );
        }

        const performedAt = await this.transfers.confirm(
          transaction,
          payment,
          transfer.id,
          processId,
          actorUserId,
        );
        await enqueueTransactionAudit(
          transaction,
          transfer.id,
          'transaction.receive',
          processId,
          [
            { name: 'status', after: 'MATCHED' },
            { name: 'paymentId', after: payment.id },
          ],
          actorUserId,
          performedAt,
        );
      },
    );
  }
}

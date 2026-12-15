import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { TransferReceipt } from '@common/interfaces/grpc/payment/v1/payment';
import type { ReconciliationReason } from '@common/interfaces/kafka/payment-events.dto';
import type { IncomingTransferEntity } from '@common/schemas/incoming-transfer.entity';
import type { PaymentEntity } from '@common/schemas/payment.entity';

import type { ProviderConfiguration } from '@payment/config/provider.configuration';
import { IncomingTransferRepository } from '@payment/transaction/repositories/incoming-transfer.repository';
import {
  lockPayment,
  isCollectionPaid,
} from '@payment/transaction/repositories/transaction.repository';

export type IncomingTransfer = Omit<
  IncomingTransferEntity,
  | 'id'
  | 'provider'
  | 'paymentId'
  | 'candidatePaymentId'
  | 'reconciliationReason'
  | 'reconciliation'
>;

function resolvePaymentCode(
  { content, code }: IncomingTransfer,
  prefix: string,
  webhookCode?: string | null,
):
  | { paymentCode: string }
  | { reason: ReconciliationReason; conflictingCode?: string } {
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

  for (const candidate of [code, webhookCode]) {
    if (candidate && candidate.toUpperCase() !== paymentCode) {
      return { reason: 'CONFLICTING_CODE', conflictingCode: candidate };
    }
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
  if (transfer.occurredAt > payment.expiresAt) {
    return 'EXPIRED';
  }
  if (
    payment.bankTransfer.bankCode !== transfer.bankCode ||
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
    processId?: string,
    webhookCode?: string | null,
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
    const conflictingCode =
      'reason' in match ? match.conflictingCode : undefined;
    const transfer = {
      ...input,
      code: conflictingCode ?? input.code,
      id: randomUUID(),
      provider: mode === 'mock' ? mode : `sepay:${mode}`,
    };

    return this.transfers.record(
      transfer,
      { conflictingCode, processId },
      async (transaction) => {
        const payment =
          'paymentCode' in match
            ? await lockPayment(transaction, { paymentCode: match.paymentCode })
            : null;

        if (!payment) {
          const reason = 'reason' in match ? match.reason : 'UNKNOWN_CODE';

          return this.transfers.requireReconciliation(
            transaction,
            transfer,
            reason,
            processId,
          );
        }

        const alreadyPaid =
          payment.status === 'EXPIRED' &&
          (await isCollectionPaid(transaction, payment.collectionId));
        const reason = alreadyPaid
          ? 'ALREADY_PAID'
          : reconciliationReason(payment, transfer);

        if (reason) {
          return this.transfers.requireReconciliation(
            transaction,
            transfer,
            reason,
            processId,
            payment.id,
          );
        }

        await this.transfers.confirm(
          transaction,
          payment,
          transfer.id,
          processId,
        );
      },
    );
  }
}

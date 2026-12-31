import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { isISO8601 } from 'class-validator';

import type {
  ReceiveWebhookRequest,
  SyncTransactionsRequest,
} from '@common/interfaces/grpc/payment/v1/payment';
import type { GrpcCallContext } from '@common/utils/rpc.util';
import { getProcessId } from '@common/utils/string.util';

import type { IncomingTransfer } from '@payment/common/incoming-transfer';
import {
  PaymentHistoryService,
  type HistoryQuery,
} from '@payment/provider/services/payment-history.service';
import { PaymentWebhookService } from '@payment/provider/services/payment-webhook.service';
import { PaymentSyncRepository } from '@payment/transaction/repositories/payment-sync.repository';
import { IncomingTransferService } from '@payment/transaction/services/incoming-transfer.service';

function parseTimestamp(value: string) {
  const timestamp = new Date(value);

  if (
    !value ||
    !isISO8601(value, { strict: true }) ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(
      value,
    ) ||
    !Number.isFinite(timestamp.getTime())
  ) {
    throw new BadRequestException('Thời gian đồng bộ phải có múi giờ hợp lệ');
  }

  return timestamp;
}

@Injectable()
export class PaymentSyncService {
  constructor(
    private readonly repository: PaymentSyncRepository,
    private readonly history: PaymentHistoryService,
    private readonly webhook: PaymentWebhookService,
    private readonly transfers: IncomingTransferService,
  ) {}

  activate(account: string) {
    return this.repository.activate(account);
  }

  async poll(account: string) {
    const { activated_at, since_id } = await this.repository.progress(account);
    const { lastId } = await this.sync({
      from: activated_at,
      sinceId: since_id,
    });

    if (lastId && lastId !== since_id) {
      await this.repository.advance(account, since_id, lastId);
    }
  }

  async receiveWebhook(request: ReceiveWebhookRequest, processId: string) {
    const transfer = this.webhook.parse(request);

    if (!transfer) {
      return;
    }

    if (!transfer.referenceCode?.trim()) {
      await this.recoverWebhook(transfer, processId);
    } else {
      await this.transfers.receive(transfer, processId);
    }
  }

  private async recoverWebhook(input: IncomingTransfer, processId: string) {
    const second = Math.floor(input.occurredAt.getTime() / 1000) * 1000;
    const matches = new Map<string, IncomingTransfer>();

    for await (const page of this.history.pages({
      from: new Date(second),
      to: new Date(second + 999),
    })) {
      for (const transfer of page.transfers) {
        if (
          transfer.amount === input.amount &&
          transfer.content === input.content
        ) {
          matches.set(transfer.providerTransactionId, transfer);
        }
      }
    }

    if (!matches.size) {
      throw new ServiceUnavailableException(
        'Transfer not yet available in history',
      );
    }

    const candidates = [...matches.values()];

    if (candidates.length === 1) {
      await this.transfers.receive(candidates[0], processId, input.code);

      return;
    }

    const hasMatchingCode = candidates.some(
      ({ code }) => code?.toUpperCase() === input.code?.toUpperCase(),
    );

    if (input.code && !hasMatchingCode) {
      const missingCode = candidates.filter(({ code }) => !code);

      if (missingCode.length === 1) {
        const [target] = missingCode;

        await this.transfers.receive(target, processId, input.code);
        matches.delete(target.providerTransactionId);
      } else if (missingCode.length > 1) {
        await this.transfers.receive(input, processId);
      }
    }

    for (const transfer of matches.values()) {
      await this.transfers.receive(transfer, processId);
    }
  }

  async syncTransactions(
    { actorUserId, from, to }: SyncTransactionsRequest,
    { processId, signal }: GrpcCallContext,
  ) {
    if (!actorUserId || !actorUserId.trim()) {
      throw new BadRequestException('Thiếu người thực hiện đồng bộ');
    }

    const start = parseTimestamp(from);
    const end = parseTimestamp(to);

    if (start > end) {
      throw new BadRequestException('Khoảng thời gian đồng bộ không hợp lệ');
    }

    const { count } = await this.sync(
      { from: start, to: end, signal },
      processId,
      actorUserId,
    );

    return { processed: count };
  }

  private async sync(
    query: HistoryQuery,
    processId: string = getProcessId(),
    actorUserId?: string,
  ) {
    let count = 0;
    let lastId = query.sinceId;

    for await (const page of this.history.pages(query)) {
      for (const transfer of page.transfers) {
        query.signal?.throwIfAborted();

        await this.transfers.receive(
          transfer,
          processId,
          undefined,
          actorUserId,
        );
        count++;
      }

      lastId = page.lastId ?? lastId;
    }

    return { count, lastId };
  }
}

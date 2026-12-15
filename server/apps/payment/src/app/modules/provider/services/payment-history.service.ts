import { setTimeout as delay } from 'node:timers/promises';

import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isISO8601, isUUID } from 'class-validator';

import type { ProviderConfiguration } from '@payment/config/provider.configuration';
import { bankTime, parseBankTime } from '@payment/provider/bank-time';
import type { IncomingTransfer } from '@payment/transaction/services/incoming-transfer.service';

export type HistoryQuery = {
  from: Date;
  to?: Date;
  sinceId?: string | null;
  signal?: AbortSignal;
};

type HistoryPage = {
  status: string;
  data: Record<string, unknown>[];
  meta: {
    pagination: { current_page: number; last_page: number; has_more: boolean };
  };
};

function incoming(
  row: Record<string, unknown>,
  provider: ProviderConfiguration,
): IncomingTransfer | null {
  if (
    typeof row.id !== 'string' ||
    !isUUID(row.id) ||
    typeof row.bank_brand_name !== 'string' ||
    typeof row.account_number !== 'string' ||
    (row.transfer_type !== 'in' && row.transfer_type !== 'out')
  ) {
    throw new ServiceUnavailableException('Invalid history record');
  }

  if (
    row.transfer_type !== 'in' ||
    row.bank_brand_name !== provider.bankCode ||
    row.account_number !== provider.accountNumber
  ) {
    return null;
  }

  if (
    typeof row.transaction_date !== 'string' ||
    !isISO8601(row.transaction_date, { strict: true }) ||
    !/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(row.transaction_date) ||
    typeof row.amount_in !== 'number' ||
    !Number.isSafeInteger(row.amount_in) ||
    row.amount_in <= 0 ||
    typeof row.transaction_content !== 'string' ||
    (row.code != null && typeof row.code !== 'string') ||
    (row.reference_number != null && typeof row.reference_number !== 'string')
  ) {
    throw new ServiceUnavailableException('Invalid history transaction');
  }

  return {
    source: 'history',
    providerTransactionId: row.id,
    bankCode: row.bank_brand_name,
    accountNumber: row.account_number,
    amount: row.amount_in,
    content: row.transaction_content,
    occurredAt: parseBankTime(row.transaction_date),
    code: row.code,
    referenceCode: row.reference_number,
  };
}

@Injectable()
export class PaymentHistoryService {
  private nextRequest = 0;

  constructor(private readonly config: ConfigService) {}

  async *pages({ from, to, sinceId, signal }: HistoryQuery) {
    const provider =
      this.config.getOrThrow<ProviderConfiguration>('PROVIDER_CONFIG');

    if (provider.mode === 'mock') {
      return;
    }

    const url = new URL(
      provider.mode === 'test'
        ? 'https://userapi-sandbox.sepay.vn/v2/transactions'
        : 'https://userapi.sepay.vn/v2/transactions',
    );
    url.search = new URLSearchParams({
      transfer_type: 'in',
      bank_brand_name: provider.bankCode,
      transaction_date_sort: 'asc',
      timestamp_format: 'iso8601',
      transaction_date_from: bankTime(from),
      per_page: '100',
    }).toString();

    if (to) {
      url.searchParams.set('transaction_date_to', bankTime(to));
    }
    if (sinceId) {
      url.searchParams.set('since_id', sinceId);
    }

    for (let page = 1; ; page++) {
      signal?.throwIfAborted();

      url.searchParams.set('page', String(page));
      const wait = Math.max(this.nextRequest - Date.now(), 0);
      this.nextRequest = Date.now() + wait + 350;

      if (wait) {
        await delay(wait, undefined, { signal });
      }

      const timeout = AbortSignal.timeout(10_000);
      const response = await fetch(url, {
        headers: { Authorization: 'Bearer ' + provider.apiToken },
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        redirect: 'error',
      });

      if (!response.ok) {
        throw new ServiceUnavailableException('History request failed');
      }

      const body = (await response.json()) as HistoryPage;
      const pagination = body?.meta?.pagination;
      const hasMore = page < pagination?.last_page;

      if (
        body?.status !== 'success' ||
        !Array.isArray(body.data) ||
        pagination?.current_page !== page ||
        !Number.isInteger(pagination.last_page) ||
        pagination.last_page < page ||
        pagination.has_more !== hasMore
      ) {
        throw new ServiceUnavailableException('Invalid history response');
      }

      const rows: Record<string, unknown>[] = body.data;
      const transfers: IncomingTransfer[] = [];

      for (const row of rows) {
        const transfer = incoming(row, provider);

        if (
          transfer &&
          transfer.occurredAt >= from &&
          (!to || transfer.occurredAt <= to)
        ) {
          transfers.push(transfer);
        }
      }

      yield { transfers, lastId: rows.at(-1)?.id as string | undefined };

      if (!pagination.has_more) {
        return;
      }
    }
  }
}

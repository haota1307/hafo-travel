import { createHmac, timingSafeEqual } from 'node:crypto';

import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { ReceiveWebhookRequest } from '@common/interfaces/grpc/payment/v1/payment';

import type { ProviderConfiguration } from '@payment/config/provider.configuration';
import { isBankTime, parseBankTime } from '@payment/provider/bank-time';
import { type IncomingTransfer } from '@payment/common/incoming-transfer';

@Injectable()
export class PaymentWebhookService {
  constructor(private readonly config: ConfigService) {}

  parse(request: ReceiveWebhookRequest): IncomingTransfer | null {
    const provider =
      this.config.getOrThrow<ProviderConfiguration>('PROVIDER_CONFIG');

    this.verify(request, provider);

    let data: Record<string, unknown> | null;

    try {
      data = JSON.parse(
        new TextDecoder('utf-8', { fatal: true }).decode(request.rawBody),
        (key, value: unknown, context?: { source: string }) =>
          key === 'id' && typeof value === 'number' ? context?.source : value,
      );
    } catch {
      throw new BadRequestException('Invalid webhook body');
    }

    if (
      typeof data?.id !== 'string' ||
      !/^[1-9]\d*$/.test(data.id) ||
      typeof data.gateway !== 'string' ||
      typeof data.accountNumber !== 'string' ||
      (data.transferType !== 'in' && data.transferType !== 'out') ||
      typeof data.transferAmount !== 'number' ||
      !isBankTime(data.transactionDate) ||
      typeof data.content !== 'string' ||
      (data.code != null && typeof data.code !== 'string') ||
      (data.referenceCode != null && typeof data.referenceCode !== 'string')
    ) {
      throw new BadRequestException('Invalid webhook payload');
    }

    if (
      data.transferType !== 'in' ||
      data.gateway !== provider.bankCode ||
      data.accountNumber !== provider.accountNumber
    ) {
      return null;
    }

    return {
      source: 'webhook',
      providerTransactionId: data.id,
      bankCode: data.gateway,
      accountNumber: data.accountNumber,
      amount: data.transferAmount,
      occurredAt: parseBankTime(data.transactionDate),
      content: data.content,
      code: data.code,
      referenceCode: data.referenceCode,
    };
  }

  private verify(
    { rawBody, timestamp, signature }: ReceiveWebhookRequest,
    { mode, webhookSecret }: ProviderConfiguration,
  ) {
    if (
      mode === 'mock' ||
      !/^\d+$/.test(timestamp) ||
      Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > 300 ||
      !/^sha256=[0-9a-fA-F]{64}$/.test(signature)
    ) {
      throw new UnauthorizedException('Invalid webhook signature');
    }

    const expected = createHmac('sha256', webhookSecret)
      .update(timestamp + '.')
      .update(rawBody)
      .digest();
    const received = Buffer.from(signature.slice('sha256='.length), 'hex');

    if (!timingSafeEqual(expected, received)) {
      throw new UnauthorizedException('Invalid webhook signature');
    }
  }
}

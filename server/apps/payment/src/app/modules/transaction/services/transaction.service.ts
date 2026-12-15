import { randomInt, randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isUUID } from 'class-validator';
import { DataSource, QueryFailedError } from 'typeorm';

import type { CreatePaymentRequest } from '@common/interfaces/grpc/payment/v1/payment';

import type { ProviderConfiguration } from '@payment/config/provider.configuration';
import { ProviderService } from '@payment/provider/services/provider.service';
import { mapPayment } from '@payment/transaction/mappers/payment.mapper';
import { PaymentEvents } from '@payment/transaction/payment-events';
import { requestCancellation } from '@payment/transaction/repositories/payment-cancellation.repository';
import { TransactionRepository } from '@payment/transaction/repositories/transaction.repository';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_CODE_ATTEMPTS = 32;

function isPaymentCodeConflict(error: unknown) {
  return (
    error instanceof QueryFailedError &&
    'code' in error.driverError &&
    error.driverError.code === '23505' &&
    'constraint' in error.driverError &&
    error.driverError.constraint === 'payments_code_key'
  );
}

function createPaymentCode(prefix: string) {
  const suffix = Array.from(
    { length: 5 },
    () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)],
  ).join('');

  return `${prefix}${suffix}`;
}

@Injectable()
export class TransactionService {
  constructor(
    private readonly transactions: TransactionRepository,
    private readonly provider: ProviderService,
    private readonly config: ConfigService,
    private readonly database: DataSource,
    private readonly events: PaymentEvents,
  ) {}

  async create(request: CreatePaymentRequest, processId: string) {
    const { amount, referenceId, collectionId, description } = request;
    const minutes =
      request.expiresInMinutes ??
      this.config.getOrThrow<number>('PAYMENT_EXPIRY_MINUTES');

    if (
      !referenceId.trim() ||
      !collectionId.trim() ||
      !request.idempotencyKey.trim() ||
      !description.trim() ||
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      minutes <= 0
    ) {
      throw new BadRequestException('Invalid payment request');
    }

    const { codePrefix } =
      this.config.getOrThrow<ProviderConfiguration>('PROVIDER_CONFIG');
    const id = randomUUID();
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + minutes * 60_000);

    for (let attempt = 1; ; attempt++) {
      const paymentCode = createPaymentCode(codePrefix);

      try {
        const payment = await this.transactions.create(
          {
            id,
            referenceId,
            collectionId,
            paymentCode,
            amount,
            description,
            status: 'PENDING',
            statusVersion: 1,
            createdAt,
            expiresAt,
            bankTransfer: this.provider.transfer({ amount, paymentCode }),
          },
          request,
          processId,
        );

        return mapPayment(payment);
      } catch (error) {
        if (!isPaymentCodeConflict(error) || attempt >= MAX_CODE_ATTEMPTS) {
          throw error;
        }
      }
    }
  }

  async get(paymentId: string, processId: string) {
    const payment = await this.findPayment(paymentId, processId);

    return mapPayment(payment);
  }

  async cancel(paymentId: string, processId: string) {
    const payment = await this.findPayment(paymentId, processId);
    const result = await requestCancellation(
      this.database,
      this.events,
      payment,
      processId,
    );

    if (result.status !== 'CANCELLED') {
      throw new ConflictException('Payment cannot be cancelled');
    }

    return mapPayment(result);
  }

  private async findPayment(paymentId: string, processId: string) {
    if (!isUUID(paymentId)) {
      throw new BadRequestException('Invalid payment ID');
    }

    const payment = await this.transactions.findById(paymentId, processId);

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    return payment;
  }
}

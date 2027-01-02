import type { EntityManager } from 'typeorm';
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

import type {
  BookingCollectionsRequest,
  BulkCancelPaymentsRequest,
  CancelPaymentRequest,
  CreatePaymentRequest,
  ReviseBookingCollectionsRequest,
} from '@common/interfaces/grpc/payment/v1/payment';

import { PaymentClock } from '@payment/common/payment-clock';
import type { ProviderConfiguration } from '@payment/config/provider.configuration';
import { ProviderService } from '@payment/provider/services/provider.service';
import { mapPayment } from '@payment/transaction/mappers/payment.mapper';
import { PaymentEvents } from '@payment/transaction/payment-events';
import { reviseBookingCollections } from '@payment/transaction/repositories/booking-collections.repository';
import { IncomingTransferRepository } from '@payment/transaction/repositories/incoming-transfer.repository';
import { voidCashReceipt } from '@payment/transaction/repositories/cash-void.repository';
import {
  requestBulkCancellation,
  requestCancellation,
} from '@payment/transaction/repositories/payment-cancellation.repository';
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
    private readonly clock: PaymentClock,
    private readonly transfers: IncomingTransferRepository,
  ) {}

  async collections(request: BookingCollectionsRequest) {
    const asOf = request.includeCurrent ? this.clock.now() : undefined;
    const { original, current, ...totals } =
      await this.transactions.collections(request, asOf);

    return {
      ...totals,
      original: original ? mapPayment(original) : undefined,
      current: current ? mapPayment(current, asOf) : undefined,
    };
  }

  revise(
    request: ReviseBookingCollectionsRequest,
    processId: string,
    manager?: EntityManager,
  ) {
    if (request.rejectedTransfer) {
      const { paymentId, transactionId } = request.rejectedTransfer;

      if (
        !request.referenceId ||
        !isUUID(paymentId) ||
        !isUUID(transactionId)
      ) {
        throw new BadRequestException('Invalid rejected booking transfer');
      }

      return this.transfers.rejectBookingTransfer(
        request.referenceId,
        request.rejectedTransfer,
        processId,
        manager,
      );
    }

    return reviseBookingCollections(
      manager ?? this.database,
      this.events,
      request,
      processId,
    );
  }

  async create(request: CreatePaymentRequest, processId: string) {
    const { amount, referenceId, collectionId, description, cash } = request;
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
      minutes <= 0 ||
      (cash &&
        (!request.booking?.createdBy ||
          !Number.isFinite(Date.parse(cash.occurredAt))))
    ) {
      throw new BadRequestException('Invalid payment request');
    }

    const { codePrefix } =
      this.config.getOrThrow<ProviderConfiguration>('PROVIDER_CONFIG');
    const id = randomUUID();
    const createdAt = this.clock.now();
    const deadline = request.booking?.holdExpiresAt;
    const expiresAt = new Date(
      Math.min(
        createdAt.getTime() + minutes * 60_000,
        deadline ? Date.parse(deadline) : Infinity,
      ),
    );

    if (!Number.isFinite(expiresAt.getTime()) || expiresAt <= createdAt) {
      throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
    }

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
            bookingCode: request.booking?.bookingCode,
            customerName: request.booking?.customerName,
            customerPhone: request.booking?.customerPhone,
            customerEmail: request.booking?.customerEmail,
            createdBy: request.booking?.createdBy,
            paymentType: request.booking?.paymentType,
            openRequest: Boolean(request.booking) && !cash,
            method: cash ? 'cash' : 'transfer',
            status: cash ? 'SUCCEEDED' : 'PENDING',
            statusVersion: cash ? 2 : 1,
            createdAt,
            expiresAt: cash ? undefined : expiresAt,
            bankTransfer: cash
              ? undefined
              : this.provider.transfer({ amount, paymentCode }),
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

  async get(paymentId: string, processId: string, bookingId?: string) {
    const payment = await this.findPayment(paymentId, processId, bookingId);
    const asOf = bookingId ? this.clock.now() : undefined;
    const collectionSettlement =
      bookingId && payment.bookingCode && payment.status === 'CANCELLED'
        ? await this.transactions.collectionSettlement(payment)
        : null;

    return {
      ...mapPayment(payment, asOf),
      collectionSettlement: collectionSettlement
        ? mapPayment(collectionSettlement, asOf)
        : undefined,
    };
  }

  async voidCashReceipt(
    { paymentId, staff }: CancelPaymentRequest,
    processId: string,
  ) {
    if (
      !isUUID(paymentId) ||
      !staff?.actorUserId.trim() ||
      !staff.reason.trim()
    ) {
      throw new BadRequestException('Invalid receipt cancellation');
    }

    const receipt = await voidCashReceipt(
      this.database,
      this.events,
      paymentId,
      staff,
      processId,
    );

    return mapPayment(receipt);
  }

  async cancel({ paymentId, staff }: CancelPaymentRequest, processId: string) {
    if (staff && (!staff.actorUserId.trim() || !staff.reason.trim())) {
      throw new BadRequestException('Invalid payment cancellation');
    }

    const payment = await this.findPayment(paymentId, processId);
    const result = await requestCancellation(
      this.database,
      this.events,
      payment,
      processId,
      staff,
    );

    if (result?.status !== 'CANCELLED') {
      throw new ConflictException('Payment cannot be cancelled');
    }

    return mapPayment(result);
  }

  async bulkCancel(
    { paymentIds, staff }: BulkCancelPaymentsRequest,
    processId: string,
  ) {
    const ids = paymentIds.map((id) => id.toLowerCase());

    if (
      !ids.length ||
      ids.some((id) => !isUUID(id)) ||
      new Set(ids).size !== ids.length ||
      !staff?.actorUserId.trim() ||
      !staff.reason.trim()
    ) {
      throw new BadRequestException('Invalid payment cancellation');
    }

    const cancelled = await requestBulkCancellation(
      this.database,
      this.events,
      ids,
      staff,
      processId,
    );

    return {
      results: paymentIds.map((paymentId, index) => ({
        paymentId,
        cancelled: cancelled.has(ids[index]),
      })),
    };
  }

  private async findPayment(
    paymentId: string,
    processId: string,
    bookingId?: string,
  ) {
    if (!isUUID(paymentId) || (bookingId !== undefined && !isUUID(bookingId))) {
      throw new BadRequestException('Invalid payment ID');
    }

    const payment = await this.transactions.findById(
      paymentId,
      processId,
      bookingId,
    );

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    return payment;
  }
}

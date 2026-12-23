import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isIn, isISO8601, isUUID } from 'class-validator';

import {
  PAYMENT_TYPES,
  PAYMENT_SORT_FIELDS,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  TRANSACTION_SORT_FIELDS,
  TRANSACTION_STATUSES,
} from '@common/constants/payment.constants';
import type {
  ListBookingPaymentsRequest,
  ListPaymentsRequest,
  ListPaymentsResponse,
  ListTransactionsRequest,
  ListTransactionsResponse,
  PaymentActivity,
  PaymentOverview,
  PaymentOverviewQuery,
  ReceiptPeriod,
} from '@common/interfaces/grpc/payment/v1/payment';

import { mapPayment } from '@payment/transaction/mappers/payment.mapper';
import { mapTransaction } from '@payment/transaction/mappers/transaction.mapper';
import { TransactionReadRepository } from '@payment/transaction/repositories/transaction-read.repository';

function listOptions<T extends string>(
  {
    page = 1,
    limit = 50,
    search = '',
    method,
    sortBy,
    sortOrder = 'desc',
  }: ListPaymentsRequest | ListTransactionsRequest,
  fields: readonly T[],
  fallback: T,
) {
  const field = fields.find((value) => value === (sortBy ?? fallback));

  if (
    page < 1 ||
    limit < 1 ||
    limit > 100 ||
    search.length > 100 ||
    !field ||
    !isIn(sortOrder, ['asc', 'desc']) ||
    (method !== undefined && !isIn(method, PAYMENT_METHODS))
  ) {
    throw new BadRequestException('Điều kiện tra cứu không hợp lệ');
  }

  return {
    skip: (page - 1) * limit,
    limit,
    search: search.trim(),
    sortBy: field,
    sortOrder,
  };
}

function validatePaymentDates(from?: string, to?: string) {
  for (const date of [from, to]) {
    if (
      date !== undefined &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isISO8601(date, { strict: true }))
    ) {
      throw new BadRequestException('Ngày tra cứu không hợp lệ');
    }
  }

  if (from && to && from > to) {
    throw new BadRequestException('Khoảng ngày tra cứu không hợp lệ');
  }
}

@Injectable()
export class TransactionReadService {
  constructor(private readonly transactions: TransactionReadRepository) {}

  async listBookingPayments({
    bookingId,
    page = 1,
    limit = 50,
  }: ListBookingPaymentsRequest): Promise<ListPaymentsResponse> {
    if (!isUUID(bookingId) || page < 1 || limit < 1 || limit > 100) {
      throw new BadRequestException(
        'Điều kiện tra cứu thanh toán không hợp lệ',
      );
    }

    const [payments, total] = await this.transactions.listBookingPayments(
      bookingId.toLowerCase(),
      (page - 1) * limit,
      limit,
    );

    const now = new Date();

    return {
      payments: payments.map((payment) => mapPayment(payment, now)),
      total,
    };
  }

  private validatePeriod({ from, to }: ReceiptPeriod) {
    if (
      !isISO8601(from, { strict: true }) ||
      !isISO8601(to, { strict: true }) ||
      !(Date.parse(from) < Date.parse(to))
    ) {
      throw new BadRequestException('Kỳ thống kê không hợp lệ');
    }
  }

  async bookingReceiptTotals(period: ReceiptPeriod) {
    this.validatePeriod(period);

    const totals = await this.transactions.bookingReceiptTotals(
      period.from,
      period.to,
    );

    return {
      totals: totals.map(({ bookingId, amount }) => ({
        bookingId,
        amount: Number(amount),
      })),
    };
  }

  async overview(query: PaymentOverviewQuery): Promise<PaymentOverview> {
    this.validatePeriod(query);

    if (!isIn(query.granularity, ['hour', 'day', 'month'])) {
      throw new BadRequestException('Kỳ thống kê không hợp lệ');
    }

    const rows = await this.transactions.overview(query);
    const collectedAmount = rows.reduce(
      (total, row) => total + Number(row.collected),
      0,
    );
    const refundedAmount = rows.reduce(
      (total, row) => total + Number(row.refunded),
      0,
    );
    const buckets = rows.map(({ start, collected, refunded }) => ({
      start: start.toISOString(),
      amount: Number(collected) - Number(refunded),
    }));

    return {
      collectedAmount,
      refundedAmount,
      netAmount: collectedAmount - refundedAmount,
      buckets,
    };
  }

  async listPayments(
    query: ListPaymentsRequest,
  ): Promise<ListPaymentsResponse> {
    const { paymentType, status } = query;
    const { skip, limit, ...filters } = listOptions(
      query,
      PAYMENT_SORT_FIELDS,
      'createdAt',
    );

    if (
      (paymentType !== undefined && !isIn(paymentType, PAYMENT_TYPES)) ||
      (status !== undefined && !isIn(status, PAYMENT_STATUSES))
    ) {
      throw new BadRequestException(
        'Điều kiện tra cứu yêu cầu thanh toán không hợp lệ',
      );
    }

    validatePaymentDates(query.createdFrom, query.createdTo);
    validatePaymentDates(query.expiresFrom, query.expiresTo);

    const now = new Date();
    const [payments, total] = await this.transactions.listPayments(
      skip,
      limit,
      { ...query, ...filters },
      now,
    );

    return {
      payments: payments.map((payment) => ({
        ...mapPayment(payment, now),
        paidAt: payment.receipt?.occurredAt.toISOString(),
      })),
      total,
    };
  }

  async list(
    query: ListTransactionsRequest,
  ): Promise<ListTransactionsResponse> {
    const { skip, limit, ...filters } = listOptions(
      query,
      TRANSACTION_SORT_FIELDS,
      'occurredAt',
    );

    if (
      query.status !== undefined &&
      !isIn(query.status, TRANSACTION_STATUSES)
    ) {
      throw new BadRequestException('Điều kiện tra cứu giao dịch không hợp lệ');
    }

    validatePaymentDates(query.occurredFrom, query.occurredTo);

    const [transfers, total] = await this.transactions.list(skip, limit, {
      ...query,
      ...filters,
    });

    return { transactions: transfers.map(mapTransaction), total };
  }

  async activity(paymentId: string): Promise<PaymentActivity> {
    if (!isUUID(paymentId)) {
      throw new BadRequestException('Mã yêu cầu thanh toán không hợp lệ');
    }

    const [history, transfers] = await Promise.all([
      this.transactions.paymentHistory(paymentId),
      this.transactions.paymentTransfers(paymentId),
    ]);

    if (!history.length) {
      throw new NotFoundException('Không tìm thấy yêu cầu thanh toán');
    }

    return {
      history: history.map(
        ({ performedAt, actorUserId, reason, ...entry }) => ({
          ...entry,
          performedAt: performedAt.toISOString(),
          actorUserId: actorUserId ?? undefined,
          reason: reason ?? undefined,
        }),
      ),
      transactions: transfers.map(mapTransaction),
    };
  }

  async get(transactionId: string) {
    if (!isUUID(transactionId)) {
      throw new BadRequestException('Mã giao dịch không hợp lệ');
    }

    const transfer = await this.transactions.findById(transactionId);

    if (!transfer) {
      throw new NotFoundException('Không tìm thấy giao dịch');
    }

    return mapTransaction(transfer);
  }
}

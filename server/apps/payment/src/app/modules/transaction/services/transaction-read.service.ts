import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isUUID } from 'class-validator';

import { TRANSACTION_STATUSES } from '@common/constants/payment.constants';
import type {
  ListTransactionsRequest,
  ListTransactionsResponse,
} from '@common/interfaces/grpc/payment/v1/payment';

import { mapTransaction } from '@payment/transaction/mappers/transaction.mapper';
import { TransactionReadRepository } from '@payment/transaction/repositories/transaction-read.repository';

@Injectable()
export class TransactionReadService {
  constructor(private readonly transactions: TransactionReadRepository) {}

  async list({
    status,
    page = 1,
    limit = 50,
  }: ListTransactionsRequest): Promise<ListTransactionsResponse> {
    const filter = TRANSACTION_STATUSES.find((value) => value === status);

    if (
      page < 1 ||
      limit < 1 ||
      limit > 100 ||
      (status !== undefined && filter === undefined)
    ) {
      throw new BadRequestException('Điều kiện tra cứu giao dịch không hợp lệ');
    }

    const [transfers, total] = await this.transactions.list(
      (page - 1) * limit,
      limit,
      filter,
    );

    return { transactions: transfers.map(mapTransaction), total };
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

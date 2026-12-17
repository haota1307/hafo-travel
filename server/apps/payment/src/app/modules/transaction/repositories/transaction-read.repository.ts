import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, type Repository } from 'typeorm';

import type { TransactionStatus } from '@common/constants/payment.constants';
import { IncomingTransferEntity } from '@common/entities/incoming-transfer.entity';

@Injectable()
export class TransactionReadRepository {
  constructor(
    @InjectRepository(IncomingTransferEntity)
    private readonly transfers: Repository<IncomingTransferEntity>,
  ) {}

  list(skip: number, take: number, status?: TransactionStatus) {
    const where = status
      ? {
          reconciliation: status === 'RECONCILED' ? Not(IsNull()) : IsNull(),
          reconciliationReason: status === 'MATCHED' ? IsNull() : Not(IsNull()),
        }
      : {};

    return this.transfers.findAndCount({
      where,
      order: { occurredAt: 'DESC', id: 'DESC' },
      skip,
      take,
    });
  }

  findById(id: string) {
    return this.transfers.findOneBy({ id });
  }
}

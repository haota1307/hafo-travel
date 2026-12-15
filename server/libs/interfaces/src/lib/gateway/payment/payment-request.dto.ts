import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsISO8601,
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';

import {
  TRANSACTION_STATUSES,
  type TransactionStatus,
} from '@common/constants/payment.constants';

export class SyncTransactionsDto {
  @IsISO8601({ strict: true })
  from: string;

  @IsISO8601({ strict: true })
  to: string;
}

export class ResolveTransactionDto {
  @Matches(/\S/)
  reason: string;
}

export class ConfirmTransactionDto extends ResolveTransactionDto {
  @IsUUID()
  paymentId: string;
}

export class ListTransactionsQueryDto {
  @ApiPropertyOptional({ enum: [...TRANSACTION_STATUSES] })
  @IsOptional()
  @IsIn(TRANSACTION_STATUSES)
  status?: TransactionStatus;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(0xffffffff)
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

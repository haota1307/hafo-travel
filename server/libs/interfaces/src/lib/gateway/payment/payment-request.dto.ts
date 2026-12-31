import { ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsISO8601,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import {
  PAYMENT_METHODS,
  PAYMENT_SORT_FIELDS,
  PAYMENT_STATUSES,
  PAYMENT_TYPES,
  TRANSACTION_SORT_FIELDS,
  TRANSACTION_STATUSES,
  type TransactionStatus,
} from '@common/constants/payment.constants';
import { DATE_ONLY_PATTERN } from '@common/utils/date.util';

export class PaymentOverviewDto {
  @IsISO8601({ strict: true })
  from: string;

  @IsISO8601({ strict: true })
  to: string;

  @IsIn(['hour', 'day', 'month'])
  granularity: string;
}

export class PaymentBookingQueryDto {
  @IsOptional()
  @IsString()
  search?: string;
}

export class ReissuePaymentDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2147483647)
  expiresInMinutes?: number;
}

class PaymentAmountDto {
  @IsOptional()
  @IsIn(PAYMENT_TYPES)
  paymentType?: (typeof PAYMENT_TYPES)[number];

  @IsUUID()
  bookingId: string;

  @Transform(({ obj, value }: { obj: PaymentAmountDto; value: unknown }) =>
    obj.paymentType === 'deposit' && typeof value === 'number'
      ? Math.round(value)
      : value,
  )
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  amount: number;
}

export class CreatePaymentDto extends IntersectionType(
  PaymentAmountDto,
  ReissuePaymentDto,
) {}

export class CollectCashDto extends PaymentAmountDto {
  @IsOptional()
  @IsUUID()
  replacePaymentId?: string;

  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/T.*(?:Z|[+-]\d\d:\d\d)$/)
  occurredAt: string;

  @IsOptional()
  @IsString()
  note?: string;
}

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

export class CancelPaymentDto {
  @Matches(/\S/)
  reason: string;
}

export class BulkCancelPaymentsDto extends CancelPaymentDto {
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsUUID('all', { each: true })
  paymentIds: string[];
}

export class ConfirmTransactionDto extends ResolveTransactionDto {
  @IsUUID()
  paymentId: string;
}

export class PaymentPaginationDto {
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

export class PaymentSearchDto extends PaymentPaginationDto {
  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: PAYMENT_METHODS })
  @IsOptional()
  @IsIn(PAYMENT_METHODS)
  method?: (typeof PAYMENT_METHODS)[number];

  @ApiPropertyOptional({ enum: ['asc', 'desc'] })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';
}

export class ListPaymentsQueryDto extends PaymentSearchDto {
  @ApiPropertyOptional({ enum: PAYMENT_SORT_FIELDS })
  @IsOptional()
  @IsIn(PAYMENT_SORT_FIELDS)
  sortBy?: (typeof PAYMENT_SORT_FIELDS)[number];

  @ApiPropertyOptional({ enum: PAYMENT_TYPES })
  @IsOptional()
  @IsIn(PAYMENT_TYPES)
  paymentType?: (typeof PAYMENT_TYPES)[number];

  @ApiPropertyOptional({ enum: PAYMENT_STATUSES })
  @IsOptional()
  @IsIn(PAYMENT_STATUSES)
  status?: (typeof PAYMENT_STATUSES)[number];

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(DATE_ONLY_PATTERN)
  @IsISO8601({ strict: true })
  createdFrom?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(DATE_ONLY_PATTERN)
  @IsISO8601({ strict: true })
  createdTo?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(DATE_ONLY_PATTERN)
  @IsISO8601({ strict: true })
  expiresFrom?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(DATE_ONLY_PATTERN)
  @IsISO8601({ strict: true })
  expiresTo?: string;
}

export class ListTransactionsQueryDto extends PaymentSearchDto {
  @ApiPropertyOptional({ enum: TRANSACTION_SORT_FIELDS })
  @IsOptional()
  @IsIn(TRANSACTION_SORT_FIELDS)
  sortBy?: (typeof TRANSACTION_SORT_FIELDS)[number];

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(DATE_ONLY_PATTERN)
  @IsISO8601({ strict: true })
  occurredFrom?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(DATE_ONLY_PATTERN)
  @IsISO8601({ strict: true })
  occurredTo?: string;

  @ApiPropertyOptional({ enum: [...TRANSACTION_STATUSES] })
  @IsOptional()
  @IsIn(TRANSACTION_STATUSES)
  status?: TransactionStatus;
}

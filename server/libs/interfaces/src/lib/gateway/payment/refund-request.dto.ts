import { IntersectionType } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

import { REFUND_ATTACHMENT_LIMIT } from '@common/constants/refund-attachment.constants';
import {
  REFUND_BANK_REFERENCE_MAX_LENGTH,
  REFUND_METHODS,
  REFUND_REASONS,
  REFUND_SORT_FIELDS,
  REFUND_STATUSES,
} from '@common/constants/refund.constants';
import { DATE_ONLY_PATTERN } from '@common/utils/date.util';

import { CatalogLocaleQueryDto } from '../booking/booking-request.dto';
import { PaymentPaginationDto } from './payment-request.dto';

export class BookingRefundsDto {
  @IsUUID()
  bookingId: string;
}

export class ListRefundsDto extends IntersectionType(
  PaymentPaginationDto,
  CatalogLocaleQueryDto,
) {
  @IsOptional()
  @IsString()
  @MaxLength(REFUND_BANK_REFERENCE_MAX_LENGTH)
  search?: string;

  @IsOptional()
  @Matches(DATE_ONLY_PATTERN)
  @IsISO8601({ strict: true })
  occurredFrom?: string;

  @IsOptional()
  @Matches(DATE_ONLY_PATTERN)
  @IsISO8601({ strict: true })
  occurredTo?: string;

  @IsOptional()
  @IsIn(REFUND_METHODS)
  method?: (typeof REFUND_METHODS)[number];

  @IsOptional()
  @IsIn(REFUND_REASONS)
  reason?: (typeof REFUND_REASONS)[number];

  @IsOptional()
  @IsIn(REFUND_STATUSES)
  status?: (typeof REFUND_STATUSES)[number];

  @IsOptional()
  @Matches(/\S/)
  @MaxLength(255)
  createdBy?: string;

  @IsOptional()
  @IsIn(REFUND_SORT_FIELDS)
  sortBy?: (typeof REFUND_SORT_FIELDS)[number];

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';
}

export class VoidRefundDto {
  @Matches(/\S/)
  reason: string;
}

export class RefundAttachmentUploadIdDto {
  @IsUUID()
  uploadId: string;
}

export class UploadRefundAttachmentDto extends IntersectionType(
  RefundAttachmentUploadIdDto,
  BookingRefundsDto,
) {}

export class AppendRefundAttachmentsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(REFUND_ATTACHMENT_LIMIT)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  attachmentIds: string[];
}

export class CreateRefundDto extends BookingRefundsDto {
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  amount: number;

  @IsIn(REFUND_METHODS)
  method: string;

  @IsOptional()
  @IsString()
  @MaxLength(REFUND_BANK_REFERENCE_MAX_LENGTH)
  bankReference?: string;

  @IsOptional()
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/T.*(?:Z|[+-]\d\d:\d\d)$/)
  occurredAt?: string;

  @IsIn(REFUND_REASONS)
  reason: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reasonDetail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(REFUND_ATTACHMENT_LIMIT)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  attachmentIds?: string[];
}

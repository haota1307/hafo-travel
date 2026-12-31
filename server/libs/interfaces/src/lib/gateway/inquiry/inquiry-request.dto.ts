import {
  ApiProperty,
  ApiPropertyOptional,
  IntersectionType,
  PickType,
} from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

import {
  INQUIRY_BULK_LIMIT,
  INQUIRY_QUEUES,
  INQUIRY_SORT_FIELDS,
  INQUIRY_STATUSES,
  INQUIRY_TRAVELER_COUNT_MAX,
  type InquiryQueue,
  type InquirySortField,
  type InquiryStatus,
} from '@common/constants/inquiry.constants';
import {
  TOUR_PAGE_LIMITS,
  TOUR_SLUG_PATTERN,
} from '@common/constants/tour.constants';
import {
  DATE_ONLY_NONZERO_YEAR_PATTERN,
  DATE_ONLY_PATTERN,
} from '@common/utils/date.util';

function trimInquiryField({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

function splitInquiryFilter({ value }: TransformFnParams): unknown {
  return typeof value === 'string'
    ? value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    : value;
}

function isProvided(_object: object, value: unknown): boolean {
  return value !== undefined;
}

function isNonEmpty(_object: object, value: unknown): boolean {
  return value !== undefined && value !== '';
}

export class CreateInquiryRequestDto {
  @ApiProperty({ maxLength: 256 })
  @Transform(trimInquiryField)
  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  name: string;

  @ApiPropertyOptional({ maxLength: 254 })
  @Transform(trimInquiryField)
  @ValidateIf(isNonEmpty)
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @ApiPropertyOptional({ maxLength: 32 })
  @Transform(trimInquiryField)
  @ValidateIf(isNonEmpty)
  @IsString()
  @MaxLength(32)
  @Matches(/^\+?[\d ().-]+$/)
  @Matches(/^(?:\D*\d){7,15}\D*$/)
  phoneNumber?: string;

  @ApiPropertyOptional({ maxLength: 5000 })
  @Transform(trimInquiryField)
  @ValidateIf(isProvided)
  @IsString()
  @MaxLength(5000)
  message?: string;

  @ApiPropertyOptional({ maxLength: TOUR_PAGE_LIMITS.slug })
  @Transform(trimInquiryField)
  @ValidateIf(isNonEmpty)
  @IsString()
  @MaxLength(TOUR_PAGE_LIMITS.slug)
  @Matches(TOUR_SLUG_PATTERN)
  retreatSlug?: string;
}

class InquiryDepartureSelectionDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  departureId: string;

  @ApiProperty({ format: 'date' })
  @IsString()
  @Matches(DATE_ONLY_NONZERO_YEAR_PATTERN)
  @IsDateString({ strict: true })
  departureDate: string;

  @ApiProperty({ enum: ['vi', 'en'] })
  @IsIn(['vi', 'en'])
  locale: 'vi' | 'en';

  @ApiProperty({ minimum: 1, maximum: INQUIRY_TRAVELER_COUNT_MAX })
  @IsInt()
  @Min(1)
  @Max(INQUIRY_TRAVELER_COUNT_MAX)
  adultCount: number;

  @ApiProperty({ minimum: 0, maximum: INQUIRY_TRAVELER_COUNT_MAX })
  @IsInt()
  @Min(0)
  @Max(INQUIRY_TRAVELER_COUNT_MAX)
  childCount: number;

  @ApiProperty({ minimum: 0, maximum: INQUIRY_TRAVELER_COUNT_MAX })
  @IsInt()
  @Min(0)
  @Max(INQUIRY_TRAVELER_COUNT_MAX)
  infantCount: number;
}

export class CreatePublicInquiryRequestDto extends CreateInquiryRequestDto {
  @ApiPropertyOptional({ type: InquiryDepartureSelectionDto })
  @ValidateIf(isProvided)
  @IsObject()
  @ValidateNested()
  @Type(() => InquiryDepartureSelectionDto)
  departureSelection?: InquiryDepartureSelectionDto;
}

export class UpdateInquiryRequestDto {
  @ApiPropertyOptional({ enum: INQUIRY_STATUSES })
  @ValidateIf(isProvided)
  @IsIn(INQUIRY_STATUSES)
  status?: InquiryStatus;

  @ApiPropertyOptional({ maxLength: 128 })
  @Transform(trimInquiryField)
  @ValidateIf(isProvided)
  @IsString()
  @MaxLength(128)
  ownerUserId?: string;

  @ApiPropertyOptional({ format: 'date' })
  @Transform(trimInquiryField)
  @ValidateIf(isNonEmpty)
  @Matches(DATE_ONLY_PATTERN)
  @IsDateString({ strict: true })
  followUp?: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @Transform(trimInquiryField)
  @ValidateIf(isProvided)
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class CreateManagedInquiryRequestDto extends IntersectionType(
  CreateInquiryRequestDto,
  UpdateInquiryRequestDto,
) {}

export class InquiryIdDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  id: string;
}

export class InquiryIdsDto {
  @ApiProperty({ type: [String], minItems: 1, maxItems: INQUIRY_BULK_LIMIT })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(INQUIRY_BULK_LIMIT)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  ids: string[];
}

export class BulkUpdateInquiriesRequestDto extends IntersectionType(
  InquiryIdsDto,
  PickType(UpdateInquiryRequestDto, ['status', 'ownerUserId'] as const),
) {}

export class ListInquiriesRequestDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @Type(() => Number)
  @ValidateIf(isProvided)
  @IsInt()
  @Min(1)
  @Max(0xffffffff)
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 10 })
  @Type(() => Number)
  @ValidateIf(isProvided)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ maxLength: 100 })
  @Transform(trimInquiryField)
  @ValidateIf(isProvided)
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ description: 'Comma-separated statuses' })
  @Transform(splitInquiryFilter)
  @ValidateIf(isProvided)
  @IsArray()
  @ArrayMaxSize(INQUIRY_STATUSES.length)
  @IsIn(INQUIRY_STATUSES, { each: true })
  status?: InquiryStatus[];

  @ApiPropertyOptional({ description: 'Comma-separated owner IDs' })
  @Transform(splitInquiryFilter)
  @ValidateIf(isProvided)
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @MaxLength(128, { each: true })
  owner?: string[];

  @ApiPropertyOptional({ enum: INQUIRY_QUEUES })
  @ValidateIf(isProvided)
  @IsIn(INQUIRY_QUEUES)
  queue?: InquiryQueue;

  @ApiPropertyOptional({ enum: INQUIRY_SORT_FIELDS })
  @ValidateIf(isProvided)
  @IsIn(INQUIRY_SORT_FIELDS)
  sortBy?: InquirySortField;

  @ApiPropertyOptional({ enum: ['asc', 'desc'] })
  @ValidateIf(isProvided)
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';
}

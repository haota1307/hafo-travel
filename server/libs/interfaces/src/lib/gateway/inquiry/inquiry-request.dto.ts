import {
  ApiProperty,
  ApiPropertyOptional,
  IntersectionType,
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
  INQUIRY_QUEUES,
  INQUIRY_SORT_FIELDS,
  INQUIRY_STATUSES,
  INQUIRY_TRAVELER_COUNT_MAX,
  type InquiryQueue,
  type InquirySortField,
  type InquiryStatus,
} from '@common/constants/inquiry.constants';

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

  @ApiPropertyOptional({ maxLength: 120 })
  @Transform(trimInquiryField)
  @ValidateIf(isNonEmpty)
  @IsString()
  @MaxLength(120)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  retreatSlug?: string;
}

class InquiryDepartureSelectionDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  departureId: string;

  @ApiProperty({ format: 'date' })
  @IsString()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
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
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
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
  @ApiProperty({ type: [String], minItems: 1, maxItems: 100 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  ids: string[];
}

export class BulkUpdateInquiriesRequestDto extends InquiryIdsDto {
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
}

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

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsDefined,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

import {
  DEPARTURE_BULK_LIMIT,
  DEPARTURE_SORT_FIELDS,
  DEPARTURE_STATUSES,
  type DepartureSortField,
  type DepartureStatus,
} from '@common/constants/departure.constants';
import {
  TOUR_BULK_DELETE_LIMIT,
  TOUR_PAGE_LIMITS,
  TOUR_SLUG_PATTERN,
  TOUR_SORT_FIELDS,
  TOUR_STATUSES,
  type TourSortField,
  type TourStatus,
} from '@common/constants/tour.constants';
import { DATE_ONLY_NONZERO_YEAR_PATTERN } from '@common/utils/date.util';

import { TourPageDto } from './tour-page.dto';

const locales = ['vi', 'en'] as const;

type CatalogLocale = (typeof locales)[number];

function trim({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class CatalogIdDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  id: string;
}

export class WriteDestinationDto {
  @ApiProperty({ maxLength: 160 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  nameVi: string;

  @ApiProperty({ maxLength: 160 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  nameEn: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  description = '';

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  mediaId?: string;

  @ApiProperty()
  @IsBoolean()
  active: boolean;
}

export class WriteMeetingPointDto {
  @ApiProperty({ maxLength: 160 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  nameVi: string;

  @ApiPropertyOptional({ maxLength: 160 })
  @Transform(trim)
  @IsString()
  @MaxLength(160)
  nameEn = '';

  @ApiProperty({ maxLength: 300 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  address: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  mapsUrl = '';

  @ApiProperty({ maxLength: 1000 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  directionsVi: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  directionsEn = '';

  @ApiProperty()
  @IsBoolean()
  active: boolean;
}

export class CatalogLocaleQueryDto {
  @ApiPropertyOptional({ enum: locales, default: 'vi' })
  @IsIn(locales)
  locale: CatalogLocale = 'vi';
}

export class DepartureQuoteQueryDto extends CatalogLocaleQueryDto {
  @ApiProperty()
  @IsUUID('4')
  departureId: string;

  @ApiProperty({ minimum: 0, maximum: 0x7fffffff })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(0x7fffffff)
  adultCount: number;

  @ApiProperty({ minimum: 0, maximum: 0x7fffffff })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(0x7fffffff)
  childCount: number;

  @ApiProperty({ minimum: 0, maximum: 0x7fffffff })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(0x7fffffff)
  infantCount: number;
}

export class CartChoiceDto extends DepartureQuoteQueryDto {
  @ApiProperty()
  @IsString()
  @MaxLength(TOUR_PAGE_LIMITS.slug)
  @Matches(TOUR_SLUG_PATTERN)
  slug: string;

  @ApiProperty()
  @IsDateString({ strict: true })
  departureDate: string;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(0xffffffff)
  priceVnd: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(0xffffffff)
  childPriceVnd?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(0xffffffff)
  infantPriceVnd?: number;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  totalVnd: number;
}

export class MergeCartDto {
  @ApiProperty({ type: [CartChoiceDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CartChoiceDto)
  items: CartChoiceDto[];
}

export class TourLocalePathDto extends CatalogIdDto {
  @ApiProperty({ enum: locales })
  @IsIn(locales)
  locale: CatalogLocale;
}

export class PublicTourPathDto {
  @ApiProperty({ maxLength: TOUR_PAGE_LIMITS.slug })
  @IsString()
  @MaxLength(TOUR_PAGE_LIMITS.slug)
  @Matches(TOUR_SLUG_PATTERN)
  slug: string;
}

export class PublicTourIdPathDto {
  @ApiProperty({ minimum: 1, maximum: 0x7fffffff })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(0x7fffffff)
  publicId: number;
}

export class PublicTourReviewsQueryDto extends CatalogLocaleQueryDto {
  @ApiPropertyOptional()
  @Transform(({ value }: TransformFnParams) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsOptional()
  @IsBoolean()
  hasImages?: boolean;

  @ApiPropertyOptional({ minimum: 1, maximum: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number;

  @ApiPropertyOptional({
    enum: ['newest', 'highest', 'lowest'],
    default: 'newest',
  })
  @IsIn(['newest', 'highest', 'lowest'])
  sort = 'newest';

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  after?: string;
}

export class PublicTourSearchQueryDto extends CatalogLocaleQueryDto {
  @ApiPropertyOptional({ maxLength: TOUR_PAGE_LIMITS.title })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(TOUR_PAGE_LIMITS.title)
  q?: string;
}

export class PublicTourListQueryDto extends PublicTourSearchQueryDto {
  @ApiPropertyOptional({
    description: 'Comma-separated destination UUIDs',
    type: String,
  })
  @Transform(({ value }: TransformFnParams) =>
    typeof value === 'string' ? value.split(',') : value,
  )
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  destinationIds?: string[];

  @ApiPropertyOptional({ minimum: 1, maximum: TOUR_PAGE_LIMITS.durationDays })
  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(TOUR_PAGE_LIMITS.durationDays)
  durationDays?: number;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(DATE_ONLY_NONZERO_YEAR_PATTERN)
  @IsDateString({ strict: true })
  departureFrom?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(DATE_ONLY_NONZERO_YEAR_PATTERN)
  @IsDateString({ strict: true })
  departureTo?: string;

  @ApiPropertyOptional({ minimum: 0, maximum: 0xffffffff })
  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(0xffffffff)
  minPrice?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 0xffffffff })
  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(0xffffffff)
  maxPrice?: number;

  @ApiPropertyOptional()
  @Transform(({ value }: TransformFnParams) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsOptional()
  @IsBoolean()
  availableOnly?: boolean;

  @ApiPropertyOptional({ minimum: 1, maximum: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  minRating?: number;

  @ApiPropertyOptional({
    enum: ['price-asc', 'price-desc', 'soonest', 'rating-desc'],
  })
  @IsOptional()
  @IsIn(['price-asc', 'price-desc', 'soonest', 'rating-desc'])
  sort?: string;

  @ApiPropertyOptional({
    minimum: 1,
    description: 'Returns 12 tours per page. Omit for all published tours.',
  })
  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(0x7fffffff)
  page?: number;
}

export class CatalogListDto extends CatalogLocaleQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(0x7fffffff)
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 10 })
  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ maxLength: 100 })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: ['asc', 'desc'] })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';
}

export class TourListDto extends CatalogListDto {
  @ApiPropertyOptional({ enum: TOUR_STATUSES })
  @IsOptional()
  @IsIn(TOUR_STATUSES)
  status?: TourStatus;

  @ApiPropertyOptional({ enum: TOUR_SORT_FIELDS })
  @IsOptional()
  @IsIn(TOUR_SORT_FIELDS)
  sortBy?: TourSortField;
}

export class BulkDeleteToursDto {
  @ApiProperty({
    type: [String],
    minItems: 1,
    maxItems: TOUR_BULK_DELETE_LIMIT,
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(TOUR_BULK_DELETE_LIMIT)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  ids: string[];
}

export class DepartureListDto extends CatalogListDto {
  @ApiPropertyOptional({ enum: DEPARTURE_STATUSES })
  @IsOptional()
  @IsIn(DEPARTURE_STATUSES)
  status?: DepartureStatus;

  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @IsOptional()
  @IsIn(['true', 'false'])
  upcoming?: 'true' | 'false';

  @ApiPropertyOptional({ enum: DEPARTURE_SORT_FIELDS })
  @IsOptional()
  @IsIn(DEPARTURE_SORT_FIELDS)
  sortBy?: DepartureSortField;
}

export class DepartureBatchDto {
  @ApiProperty({
    type: [String],
    minItems: 1,
    maxItems: DEPARTURE_BULK_LIMIT,
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(DEPARTURE_BULK_LIMIT)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  ids: string[];
}

export class BulkUpdateDepartureStatusDto extends DepartureBatchDto {
  @ApiProperty({ enum: DEPARTURE_STATUSES })
  @IsIn(DEPARTURE_STATUSES)
  status: DepartureStatus;
}

class TourGuestAgeRulesDto {
  @ApiProperty({ minimum: 1, maximum: 0x7fffffff })
  @IsInt()
  @Min(1)
  @Max(0x7fffffff)
  childMinAge: number;

  @ApiProperty({ minimum: 1, maximum: 0x7fffffff })
  @IsInt()
  @Min(1)
  @Max(0x7fffffff)
  adultMinAge: number;
}

export class UpdateTourGuestAgeRulesDto {
  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID('4')
  agePolicyId?: string | null;

  @ApiPropertyOptional({ type: TourGuestAgeRulesDto, nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => TourGuestAgeRulesDto)
  guestAgeRules?: TourGuestAgeRulesDto | null;
}

export class CreateTourDto extends UpdateTourGuestAgeRulesDto {
  @ApiPropertyOptional({ type: [String] })
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  destinationIds: string[] = [];

  @ApiProperty({ maxLength: TOUR_PAGE_LIMITS.title })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(TOUR_PAGE_LIMITS.title)
  title: string;

  @ApiProperty({ maxLength: TOUR_PAGE_LIMITS.title })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(TOUR_PAGE_LIMITS.title)
  locationLabel: string;

  @ApiProperty({ minimum: 1, maximum: TOUR_PAGE_LIMITS.durationDays })
  @IsInt()
  @Min(1)
  @Max(TOUR_PAGE_LIMITS.durationDays)
  durationDays: number;

  @ApiPropertyOptional({ minimum: 0, maximum: TOUR_PAGE_LIMITS.durationNights })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(TOUR_PAGE_LIMITS.durationNights)
  durationNights?: number;
}

export class WriteTourPageDto {
  @ApiProperty({ minimum: 0, maximum: 0xffffffff })
  @IsInt()
  @Min(0)
  @Max(0xffffffff)
  version: number;

  @ApiProperty({ type: TourPageDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => TourPageDto)
  page: TourPageDto;
}

export class WriteAgePolicyDto extends TourGuestAgeRulesDto {
  @ApiProperty({ maxLength: 160 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  name: string;

  @ApiProperty()
  @IsBoolean()
  active: boolean;

  @ApiPropertyOptional()
  @IsBoolean()
  confirmDuplicateAges = false;
}

export class WriteDepartureDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  tourId: string;

  @ApiProperty({ format: 'date' })
  @IsString()
  @Matches(DATE_ONLY_NONZERO_YEAR_PATTERN)
  @IsDateString({ strict: true })
  departureDate: string;

  @ApiProperty({ minimum: 1, maximum: 0x7fffffff })
  @IsInt()
  @Min(1)
  @Max(0x7fffffff)
  capacity: number;

  @ApiProperty({ minimum: 0, maximum: 0xffffffff })
  @IsInt()
  @Min(0)
  @Max(0xffffffff)
  priceVnd: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 0xffffffff, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(0xffffffff)
  childPriceVnd?: number | null;

  @ApiPropertyOptional({ minimum: 0, maximum: 0xffffffff, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(0xffffffff)
  infantPriceVnd?: number | null;

  @ApiProperty({ enum: DEPARTURE_STATUSES })
  @IsIn(DEPARTURE_STATUSES)
  status: DepartureStatus;
}

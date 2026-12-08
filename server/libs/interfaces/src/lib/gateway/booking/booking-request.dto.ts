import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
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
  ValidateIf,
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
  TOUR_SORT_FIELDS,
  TOUR_STATUSES,
  type TourSortField,
  type TourStatus,
} from '@common/constants/tour.constants';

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

export class CatalogLocaleQueryDto {
  @ApiPropertyOptional({ enum: locales, default: 'vi' })
  @IsIn(locales)
  locale: CatalogLocale = 'vi';
}

export class TourLocalePathDto extends CatalogIdDto {
  @ApiProperty({ enum: locales })
  @IsIn(locales)
  locale: CatalogLocale;
}

export class PublicTourPathDto {
  @ApiProperty({ maxLength: 120 })
  @IsString()
  @MaxLength(120)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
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

class CatalogListDto extends CatalogLocaleQueryDto {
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

export class CreateTourDto {
  @ApiProperty({ maxLength: 256 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  title: string;

  @ApiProperty({ maxLength: 256 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  locationLabel: string;

  @ApiProperty({ minimum: 1, maximum: 365 })
  @IsInt()
  @Min(1)
  @Max(365)
  durationDays: number;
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
  @ApiProperty({ type: TourGuestAgeRulesDto, nullable: true })
  @ValidateIf((_object, value) => value !== null)
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => TourGuestAgeRulesDto)
  guestAgeRules: TourGuestAgeRulesDto | null;
}

export class WriteDepartureDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  tourId: string;

  @ApiProperty({ format: 'date' })
  @IsString()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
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

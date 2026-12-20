import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  IsDateString,
  IsEmail,
  IsInt,
  IsIn,
  Matches,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  IsArray,
  ValidateNested,
} from 'class-validator';

import {
  BOOKING_PAYMENT_STATUSES,
  BOOKING_SORT_FIELDS,
  type BookingSortField,
} from '@common/constants/booking.constants';

import { CatalogLocaleQueryDto, CatalogListDto } from './booking-request.dto';

function trim({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class BookingListDto extends CatalogListDto {
  @ApiPropertyOptional({ enum: BOOKING_SORT_FIELDS })
  @IsOptional()
  @IsIn(BOOKING_SORT_FIELDS)
  sortBy?: BookingSortField;

  @ApiPropertyOptional({
    enum: ['pending', 'confirmed', 'cancelled', 'expiring'],
  })
  @IsOptional()
  @IsIn(['pending', 'confirmed', 'cancelled', 'expiring'])
  status?: string;

  @ApiPropertyOptional({ enum: BOOKING_PAYMENT_STATUSES })
  @IsOptional()
  @IsIn(BOOKING_PAYMENT_STATUSES)
  paymentStatus?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  tourId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  departureId?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  createdFrom?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  createdTo?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  departureFrom?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  departureTo?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  inquiryId?: string;
}

export class BookingPriceDto {
  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  discountVnd?: number;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  surchargeVnd?: number;

  @ApiPropertyOptional()
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  discountReason?: string;

  @ApiPropertyOptional()
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  surchargeReason?: string;
}

export class BookingPassengerDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @ApiProperty({ enum: ['adult', 'child', 'infant'] })
  @IsIn(['adult', 'child', 'infant'])
  ageGroup: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  dateOfBirth?: string;

  @ApiPropertyOptional({ enum: ['male', 'female', 'other'] })
  @IsOptional()
  @IsIn(['male', 'female', 'other'])
  gender?: string;

  @ApiPropertyOptional()
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phoneNumber?: string;

  @ApiPropertyOptional()
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  note?: string;
}

export class UpdateBookingPassengersDto {
  @ApiProperty({ type: [BookingPassengerDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BookingPassengerDto)
  passengers: BookingPassengerDto[];
}

export class BookingContactDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @ApiPropertyOptional()
  @Transform(trim)
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @ApiPropertyOptional()
  @Transform(trim)
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  phoneNumber?: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MaxLength(5000)
  note: string;
}

export class BookingDuplicateDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  departureId: string;

  @ApiPropertyOptional()
  @Transform(trim)
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @ApiPropertyOptional()
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phoneNumber?: string;
}

export class CreateBookingDto extends BookingPriceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  customerUserId?: string;

  @ApiPropertyOptional({ type: [BookingPassengerDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BookingPassengerDto)
  passengers?: BookingPassengerDto[];

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  inquiryId?: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @ApiPropertyOptional()
  @Transform(trim)
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @ApiPropertyOptional()
  @Transform(trim)
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  phoneNumber?: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  departureId: string;

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  @Max(0x7fffffff)
  adultCount: number;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(0x7fffffff)
  childCount: number;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(0x7fffffff)
  infantCount: number;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString({ strict: true })
  holdExpiresAt?: string;

  @ApiPropertyOptional()
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  note?: string;
}

export class ConfirmBookingDto {
  @ApiPropertyOptional()
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  note?: string;
}

export class CancelBookingDto extends ConfirmBookingDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  expectedPaidVnd?: number;

  @ApiProperty({
    enum: [
      'customer_requested',
      'unpaid',
      'departure_cancelled',
      'duplicate',
      'other',
    ],
  })
  @IsIn([
    'customer_requested',
    'unpaid',
    'departure_cancelled',
    'duplicate',
    'other',
  ])
  reason: string;
}

export class ExtendBookingHoldDto {
  @ApiProperty({ format: 'date-time' })
  @IsDateString({ strict: true })
  @Matches(/(Z|[+-]\d{2}:\d{2})$/)
  holdExpiresAt: string;
}

export { CatalogLocaleQueryDto };

export class UpdateBookingCountsDto {
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  @Max(0x7fffffff)
  adultCount: number;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(0x7fffffff)
  childCount: number;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(0x7fffffff)
  infantCount: number;

  @ApiPropertyOptional()
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  reason?: string;
}

export class ChangeBookingDepartureDto {
  @ApiProperty()
  @IsUUID()
  departureId: string;

  @ApiPropertyOptional()
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  reason?: string;
}

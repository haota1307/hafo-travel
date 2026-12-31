import { ApiProperty, ApiPropertyOptional, PickType } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsDateString,
  IsBoolean,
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
  BOOKING_REFUND_STATUSES,
  BOOKING_SORT_FIELDS,
  TOUR_REVIEW_LIMITS,
  TOUR_REVIEW_SORT_FIELDS,
  TOUR_REVIEW_MODERATION_ACTIONS,
  TOUR_REVIEW_STATUSES,
  CUSTOMER_BOOKING_CANCELLATION_REASONS,
  type BookingSortField,
} from '@common/constants/booking.constants';

import {
  DATE_ONLY_PATTERN,
  TIMEZONE_SUFFIX_PATTERN,
} from '@common/utils/date.util';

import { CatalogLocaleQueryDto, CatalogListDto } from './booking-request.dto';

function trim({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class ModerateTourReviewDto {
  @ApiProperty({ enum: TOUR_REVIEW_MODERATION_ACTIONS })
  @IsIn(TOUR_REVIEW_MODERATION_ACTIONS)
  action!: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  reason!: string;
}

export class ReplyToTourReviewDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  reply!: string;
}

export class SubmitTourReviewDto {
  @ApiProperty({
    minimum: TOUR_REVIEW_LIMITS.minRating,
    maximum: TOUR_REVIEW_LIMITS.maxRating,
  })
  @IsInt()
  @Min(TOUR_REVIEW_LIMITS.minRating)
  @Max(TOUR_REVIEW_LIMITS.maxRating)
  rating!: number;

  @ApiPropertyOptional({ maxLength: TOUR_REVIEW_LIMITS.maxCommentLength })
  @IsOptional()
  @IsString()
  @MaxLength(TOUR_REVIEW_LIMITS.maxCommentLength)
  comment?: string;

  @ApiPropertyOptional({
    type: [String],
    maxItems: TOUR_REVIEW_LIMITS.maxImages,
  })
  @IsArray()
  @ArrayMaxSize(TOUR_REVIEW_LIMITS.maxImages)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  mediaIds: string[] = [];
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

  @ApiPropertyOptional({ enum: BOOKING_REFUND_STATUSES })
  @IsOptional()
  @IsIn(BOOKING_REFUND_STATUSES)
  refundStatus?: string;

  @ApiPropertyOptional({ enum: ['pending'] })
  @IsOptional()
  @IsIn(['pending'])
  customerRequest?: string;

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
  @Matches(DATE_ONLY_PATTERN)
  @IsDateString({ strict: true })
  createdFrom?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(DATE_ONLY_PATTERN)
  @IsDateString({ strict: true })
  createdTo?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(DATE_ONLY_PATTERN)
  @IsDateString({ strict: true })
  departureFrom?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(DATE_ONLY_PATTERN)
  @IsDateString({ strict: true })
  departureTo?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  inquiryId?: string;
}

export class TourReviewListDto extends PickType(BookingListDto, [
  'locale',
  'page',
  'limit',
  'sortOrder',
  'search',
  'tourId',
  'createdFrom',
  'createdTo',
]) {
  @ApiPropertyOptional({ enum: TOUR_REVIEW_SORT_FIELDS })
  @IsOptional()
  @IsIn(TOUR_REVIEW_SORT_FIELDS)
  sortBy?: string;

  @ApiPropertyOptional({ enum: TOUR_REVIEW_STATUSES })
  @IsOptional()
  @IsIn(TOUR_REVIEW_STATUSES)
  status?: string;

  @ApiPropertyOptional({
    minimum: TOUR_REVIEW_LIMITS.minRating,
    maximum: TOUR_REVIEW_LIMITS.maxRating,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(TOUR_REVIEW_LIMITS.minRating)
  @Max(TOUR_REVIEW_LIMITS.maxRating)
  rating?: number;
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
  @Matches(DATE_ONLY_PATTERN)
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

export class UpdateBookingPassengerDto extends BookingPassengerDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  id?: string;
}

export class UpdateBookingPassengersDto {
  @ApiProperty({ type: [UpdateBookingPassengerDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpdateBookingPassengerDto)
  passengers: UpdateBookingPassengerDto[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  confirmedPresentPassengerIds?: string[];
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

export class UpdateCustomerBookingContactDto extends PickType(
  BookingContactDto,
  ['name'] as const,
) {
  @ApiProperty()
  @Transform(trim)
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  phoneNumber: string;
}

export class CreateCustomerBookingDto extends PickType(CreateBookingDto, [
  'departureId',
  'adultCount',
  'childCount',
  'infantCount',
  'name',
  'note',
] as const) {
  @ApiProperty()
  @Transform(trim)
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  phoneNumber: string;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  expectedAdultPriceVnd: number;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  expectedChildPriceVnd?: number;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  expectedInfantPriceVnd?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowAdditionalBooking?: boolean;

  @ApiPropertyOptional({ enum: ['deposit', 'full'] })
  @IsOptional()
  @IsIn(['deposit', 'full'])
  paymentChoice?: 'deposit' | 'full';
}

export class ConfirmBookingDto {
  @ApiPropertyOptional()
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  note?: string;
}

export class CancelCustomerBookingDto {
  @ApiProperty({ enum: CUSTOMER_BOOKING_CANCELLATION_REASONS })
  @IsIn(CUSTOMER_BOOKING_CANCELLATION_REASONS)
  reason: (typeof CUSTOMER_BOOKING_CANCELLATION_REASONS)[number];
}

export class RequestCustomerBookingDepartureChangeDto {
  @ApiProperty()
  @IsUUID('4')
  departureId: string;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  expectedTotalVnd: number;

  @ApiProperty()
  @IsInt()
  @Min(Number.MIN_SAFE_INTEGER)
  @Max(Number.MAX_SAFE_INTEGER)
  expectedPriceDifferenceVnd: number;

  @ApiProperty({ format: 'date' })
  @Matches(DATE_ONLY_PATTERN)
  expectedDepartureDate: string;
}

export class BookingCustomerRequestParamsDto {
  @IsUUID('4')
  id: string;

  @IsUUID('4')
  requestId: string;
}

export class ResolveBookingCancellationRequestDto {
  @ApiProperty({ enum: ['approved', 'rejected'] })
  @IsIn(['approved', 'rejected'])
  decision: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  reason: string;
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
  @Matches(TIMEZONE_SUFFIX_PATTERN)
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
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  sourceDepartureId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(DATE_ONLY_PATTERN)
  expectedDepartureDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  expectedTotalVnd?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  supportDiscountVnd?: number;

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

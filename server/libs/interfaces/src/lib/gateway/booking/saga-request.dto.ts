import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const names = [
  'BookingCheckoutSaga',
  'BookingPaymentSettlementSaga',
  'DepartureCancellationSaga',
  'DepartureCancellationBookingSaga',
  'BookingDepartureChangeSaga',
  'BookingRefundSaga',
];
const statuses = ['processing', 'waiting', 'intervention', 'completed'];

export class SagaInterventionDto {
  @ApiProperty()
  @IsString()
  @Matches(/^[a-zA-Z]{1,80}$/)
  step: string;

  @ApiProperty()
  @IsIn(['execute', 'compensate'])
  direction: string;

  @ApiProperty()
  @IsIn(['retry', 'verify', 'confirm'])
  action: string;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(0xffffffff)
  revision: number;

  @ApiProperty({ maxLength: 500 })
  @IsString()
  @Matches(/\S/)
  @MaxLength(500)
  reason: string;
}

export class SagaListDto {
  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsISO8601({ strict: true, strictSeparator: true })
  from?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsISO8601({ strict: true, strictSeparator: true })
  to?: string;

  @ApiPropertyOptional({ enum: [...names], isArray: true })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? [value] : value,
  )
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(names.length)
  @IsIn(names, { each: true })
  names?: string[];

  @ApiPropertyOptional({ enum: [...statuses], isArray: true })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? [value] : value,
  )
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(statuses.length)
  @IsIn(statuses, { each: true })
  statuses?: string[];

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(0xffffffff)
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

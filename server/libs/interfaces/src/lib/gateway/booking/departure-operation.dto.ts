import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsInt,
  Max,
  Min,
  IsString,
  MaxLength,
  IsIn,
  IsOptional,
  IsUUID,
  Matches,
  ValidateIf,
} from 'class-validator';

import {
  DEPARTURE_ATTENDANCE_STATUSES,
  DEPARTURE_OPERATION_STATUSES,
  type DepartureOperationStatus,
} from '@common/constants/departure-operation.constants';

import { ACCOUNT_ID_PATTERN } from '@common/constants/identity-list-sort.constants';

import { CatalogListDto } from './booking-request.dto';

export class ConfirmDepartureDto {
  @ApiProperty()
  @Matches(/^[a-f0-9]{64}$/)
  manifestRevision: string;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(2147483647)
  confirmedAbsentCount: number;
}

export class ReopenDepartureDto {
  @ApiProperty({ maxLength: 1000 })
  @IsString()
  @MaxLength(1000)
  @Matches(/\S/)
  reason: string;
}

export class UpdateDepartureAttendanceDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  bookingId: string;

  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/^[a-zA-Z0-9:-]{1,64}$/)
  rowKey?: string;

  @ApiProperty({ enum: DEPARTURE_ATTENDANCE_STATUSES })
  @IsIn(DEPARTURE_ATTENDANCE_STATUSES)
  status: string;
}

const dateOnly = /^(?!0000)\d{4}-\d{2}-\d{2}$/;

export class DepartureOperationListDto extends CatalogListDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  tourId?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(dateOnly)
  @IsDateString({ strict: true })
  dateFrom?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(dateOnly)
  @IsDateString({ strict: true })
  dateTo?: string;

  @ApiPropertyOptional({ enum: DEPARTURE_OPERATION_STATUSES })
  @IsOptional()
  @IsIn(DEPARTURE_OPERATION_STATUSES)
  operationStatus?: DepartureOperationStatus;

  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @IsOptional()
  @IsIn(['true', 'false'])
  includePast?: 'true' | 'false';

  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @IsOptional()
  @IsIn(['true', 'false'])
  missingMeeting?: 'true' | 'false';

  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @IsOptional()
  @IsIn(['true', 'false'])
  missingPassengers?: 'true' | 'false';

  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @IsOptional()
  @IsIn(['true', 'false'])
  excludeDeparted?: 'true' | 'false';

  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @IsOptional()
  @IsIn(['true', 'false'])
  hasConfirmedBookings?: 'true' | 'false';
  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @IsOptional()
  @IsIn(['true', 'false'])
  mine?: 'true' | 'false';
}

export class UpdateDepartureOperatorDto {
  @ApiProperty({ type: String, nullable: true })
  @ValidateIf((_request, value) => value !== null)
  @Matches(ACCOUNT_ID_PATTERN)
  operatorId: string | null;
}

export class UpdateDepartureMeetingDto {
  @ApiProperty({ format: 'date' })
  @Matches(dateOnly)
  @IsDateString({ strict: true })
  date: string;

  @ApiProperty({ example: '22:00' })
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  time: string;

  @ApiProperty()
  @IsString()
  @MaxLength(160)
  locationName: string;

  @ApiProperty()
  @IsString()
  @MaxLength(300)
  address: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  mapsUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  contactPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

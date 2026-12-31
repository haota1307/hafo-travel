import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsArray,
  ArrayMinSize,
  ValidateNested,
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
  DEPARTURE_CANCELLATION_REASONS,
  DEPARTURE_ATTENDANCE_STATUSES,
  DEPARTURE_OPERATION_STATUSES,
  RESTRICTED_DEPARTURE_TASK_KINDS,
  type DepartureOperationStatus,
} from '@common/constants/departure-operation.constants';

import { ACCOUNT_ID_PATTERN } from '@common/constants/identity-list-sort.constants';
import {
  DATE_ONLY_NONZERO_YEAR_PATTERN,
  DATE_ONLY_PATTERN,
  TIME_HH_MM_PATTERN,
} from '@common/utils/date.util';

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

export class CancelDepartureDto {
  @ApiProperty()
  @Matches(/^[a-f0-9]{64}$/)
  impactRevision: string;

  @ApiProperty({ enum: DEPARTURE_CANCELLATION_REASONS })
  @IsIn(DEPARTURE_CANCELLATION_REASONS)
  reason: string;

  @ApiProperty()
  @IsString()
  @MaxLength(1000)
  @Matches(/\S/)
  explanation: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  internalNote?: string;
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

export class DepartureOperationListDto extends CatalogListDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  tourId?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(DATE_ONLY_NONZERO_YEAR_PATTERN)
  @IsDateString({ strict: true })
  dateFrom?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(DATE_ONLY_NONZERO_YEAR_PATTERN)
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

export class CancellationCaseQueryDto {
  @IsOptional() @IsUUID() departureId?: string;
}

export class CancellationCaseKeyDto {
  @IsUUID() departureId: string;
  @IsUUID() bookingId: string;
}

export class AssignCancellationCasesDto extends UpdateDepartureOperatorDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CancellationCaseKeyDto)
  cases: CancellationCaseKeyDto[];
}

export class CancellationContactDto extends CancellationCaseKeyDto {
  @IsString() @Matches(/\S/) @MaxLength(1000) note: string;
  @IsOptional() @IsDateString({ strict: true }) appointment?: string;
  @IsOptional()
  @IsIn(['change_requested', 'refund_requested', 'awaiting_response'])
  choice?: string;
}

export class UpdateDepartureMeetingDto {
  @ApiProperty({ format: 'date' })
  @Matches(DATE_ONLY_NONZERO_YEAR_PATTERN)
  @IsDateString({ strict: true })
  date: string;

  @ApiProperty({ example: '22:00' })
  @Matches(TIME_HH_MM_PATTERN)
  time: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  meetingPointId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  reapplyMeetingPoint?: boolean;

  @ApiPropertyOptional()
  @IsString()
  @MaxLength(160)
  locationName = '';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  locationNameEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  directionsVi?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  directionsEn?: string;

  @ApiPropertyOptional()
  @IsString()
  @MaxLength(300)
  address = '';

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

export class DepartureTaskDto {
  @IsIn([
    'complaint',
    'incident',
    'invoice',
    'compensation',
    'dispute',
    ...RESTRICTED_DEPARTURE_TASK_KINDS,
  ])
  kind: string;

  @IsOptional() @IsString() @MaxLength(200) party?: string;

  @IsOptional()
  @IsUUID()
  transactionId?: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(1000)
  content: string;

  @Matches(ACCOUNT_ID_PATTERN)
  operatorId: string;

  @Matches(DATE_ONLY_PATTERN)
  @IsDateString({ strict: true })
  dueDate: string;

  @IsOptional()
  @IsUUID()
  bookingId?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  amountVnd?: number;

  @IsOptional()
  @IsString()
  @MaxLength(3500000)
  proof?: string;
}

export class UpdateDepartureTaskDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  amountVnd?: number;

  @IsUUID()
  taskId: string;

  @IsInt()
  @Min(1)
  revision: number;

  @IsIn(['pending', 'processing', 'completed'])
  status: string;

  @IsOptional()
  @Matches(ACCOUNT_ID_PATTERN)
  operatorId?: string;

  @IsOptional()
  @Matches(DATE_ONLY_PATTERN)
  @IsDateString({ strict: true })
  dueDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  result?: string;

  @IsOptional()
  @IsString()
  @MaxLength(3500000)
  proof?: string;
}

export class CompleteDepartureDto {
  @Matches(/^[a-f0-9]{64}$/)
  completionRevision: string;

  @IsBoolean()
  collectionsRecorded: boolean;

  @IsBoolean()
  cashReceipted: boolean;

  @IsBoolean()
  hasShortage: boolean;

  @IsOptional()
  @IsBoolean()
  shortageApproved?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  shortageExplanation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  shortageResolution?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DepartureTaskDto)
  tasks?: DepartureTaskDto[];

  @ApiProperty()
  @IsBoolean()
  returned: boolean;

  @ApiProperty()
  @IsBoolean()
  passengersAccountedFor: boolean;

  @ApiProperty()
  @IsBoolean()
  safetyControlled: boolean;

  @ApiProperty()
  @IsBoolean()
  emergenciesReceived: boolean;

  @ApiProperty()
  @IsDateString({ strict: true })
  @Matches(/T.*(Z|[+-]\d{2}:\d{2})$/)
  actualReturnAt: string;

  @ApiProperty()
  @IsIn(['planned', 'changed', 'incident'])
  outcome: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  dateReason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  exceptions?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

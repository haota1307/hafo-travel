import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

import {
  MANUAL_DEPARTURE_NOTICE_KINDS,
  type ManualDepartureNoticeKind,
} from '@common/constants/departure-operation.constants';

import { CatalogIdDto } from './booking-request.dto';

export class DepartureNotificationIdDto extends CatalogIdDto {
  @IsUUID('4')
  notificationId: string;
}

export class PreviewDepartureNotificationsDto {
  @IsOptional()
  @IsIn(MANUAL_DEPARTURE_NOTICE_KINDS)
  kind?: ManualDepartureNoticeKind;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

class DepartureNotificationSelectionDto {
  @IsUUID()
  bookingId: string;

  @Matches(/^[a-f0-9]{64}$/)
  previewKey: string;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  subject?: string;

  @IsOptional()
  @IsString()
  @MaxLength(12000)
  text?: string;
}

export class QueueDepartureNotificationsDto extends PreviewDepartureNotificationsDto {
  @IsUUID()
  requestId: string;

  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => DepartureNotificationSelectionDto)
  selections: DepartureNotificationSelectionDto[];
}

export class RetryDepartureNotificationDto {
  @IsUUID()
  requestId: string;
}

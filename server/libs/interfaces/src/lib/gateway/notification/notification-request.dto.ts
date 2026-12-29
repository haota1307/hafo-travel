import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class ListNotificationsDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(0x7fffffff)
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ enum: ['read', 'unread'] })
  @IsOptional()
  @IsIn(['read', 'unread'])
  status?: string;

  @ApiPropertyOptional({ example: 'BOOKING_HELD' })
  @IsOptional()
  @Matches(/^[A-Z][A-Z0-9_]{0,99}$/)
  type?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(/^[1-9]\d{3}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  from?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(/^[1-9]\d{3}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  to?: string;
}

export class SetNotificationReadDto {
  @IsBoolean()
  read!: boolean;
}

export class NotificationPreferencesDto {
  @IsBoolean()
  toast!: boolean;

  @IsBoolean()
  sound!: boolean;

  @IsBoolean()
  newInquiries!: boolean;

  @IsBoolean()
  newBookings!: boolean;

  @IsBoolean()
  reminders!: boolean;
}

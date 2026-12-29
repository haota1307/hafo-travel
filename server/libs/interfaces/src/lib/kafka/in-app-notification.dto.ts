import { Type } from 'class-transformer';
import {
  IsDefined,
  IsIn,
  IsInt,
  Max,
  Min,
  IsISO8601,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

class NotificationTargetDto {
  @IsString()
  @IsNotEmpty()
  kind!: string;

  @IsString()
  @IsNotEmpty()
  id!: string;
}

const workActions = [
  'OPEN',
  'ASSIGN',
  'REMIND',
  'UNASSIGN',
  'COMPLETE',
  'RESCHEDULE',
] as const;

export class NotificationWorkDto {
  @IsString()
  @IsNotEmpty()
  key!: string;

  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  version!: number;

  @IsIn(workActions)
  action!: (typeof workActions)[number];
}

export class CreateInAppNotificationDto {
  @IsString()
  @IsNotEmpty()
  type!: string;

  @IsIn(['NORMAL', 'ATTENTION', 'URGENT'])
  priority!: 'NORMAL' | 'ATTENTION' | 'URGENT';

  @IsISO8601({ strict: true, strictSeparator: true })
  occurredAt!: string;

  @IsString()
  @IsNotEmpty()
  occurrenceId!: string;

  @IsOptional()
  @IsString()
  actorUserId?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  recipientUserId?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  assigneeUserId?: string;

  @IsDefined()
  @ValidateNested()
  @Type(() => NotificationTargetDto)
  target!: NotificationTargetDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => NotificationWorkDto)
  work?: NotificationWorkDto;

  @IsObject()
  data!: Record<string, string>;
}

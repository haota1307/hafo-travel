import { ApiPropertyOptional } from '@nestjs/swagger';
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
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import {
  type AuditAction,
  AUDIT_ACTION_TARGETS,
  AUDIT_LIST_SORT_FIELDS,
  type AuditListSortField,
} from '@common/constants/audit.constants';

import { ListSortQueryDto } from '../common/list-sort-query.dto';

const auditActions = Object.keys(AUDIT_ACTION_TARGETS);

export class ListAuditEventsRequestDto extends ListSortQueryDto {
  @ApiPropertyOptional({ enum: [...AUDIT_LIST_SORT_FIELDS] })
  @IsOptional()
  @IsIn(AUDIT_LIST_SORT_FIELDS)
  sortBy?: AuditListSortField;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsISO8601({ strict: true, strictSeparator: true })
  from?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsISO8601({ strict: true, strictSeparator: true })
  to?: string;

  @ApiPropertyOptional({ enum: auditActions })
  @IsOptional()
  @IsIn(auditActions)
  action?: AuditAction;

  @ApiPropertyOptional({ enum: auditActions, isArray: true })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? [value] : value,
  )
  @IsArray()
  @ArrayMaxSize(auditActions.length)
  @ArrayUnique()
  @IsIn(auditActions, { each: true })
  actions?: AuditAction[];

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

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  cursor?: string;
}

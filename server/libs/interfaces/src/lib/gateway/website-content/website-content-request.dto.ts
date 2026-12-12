import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

import { LIST_SORT_ORDERS } from '@common/constants/identity-list-sort.constants';
import {
  CONTENT_KINDS,
  CONTENT_LOCALES,
  CONTENT_SORT_FIELDS,
  CONTENT_STATUSES,
  CONTENT_LIST_LIMITS,
} from '@common/constants/website-content.constants';

import type {
  ContentData,
  ContentKind,
  ContentLocale,
  ContentSortField,
  ContentStatus,
} from '../../website-content/website-content';

function arrayValue({ value }: { value: unknown }) {
  return Array.isArray(value) ? value : [value];
}

function booleanValue({ value }: { value: unknown }) {
  return value === 'true' ? true : value === 'false' ? false : value;
}

export class ContentLocaleDto {
  @IsIn(CONTENT_LOCALES)
  locale!: ContentLocale;
}

export class PublicContentQueryDto extends ContentLocaleDto {
  @IsIn(CONTENT_KINDS)
  kind!: ContentKind;
}

export class ContentListDto extends ContentLocaleDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(CONTENT_LIST_LIMITS.page)
  page = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(CONTENT_LIST_LIMITS.limit)
  limit = 10;

  @IsOptional()
  @IsString()
  @MaxLength(CONTENT_LIST_LIMITS.search)
  search?: string;

  @IsOptional()
  @Transform(arrayValue)
  @IsArray()
  @ArrayMaxSize(CONTENT_STATUSES.length)
  @IsIn(CONTENT_STATUSES, { each: true })
  viStatus?: ContentStatus[];

  @IsOptional()
  @Transform(arrayValue)
  @IsArray()
  @ArrayMaxSize(CONTENT_STATUSES.length)
  @IsIn(CONTENT_STATUSES, { each: true })
  enStatus?: ContentStatus[];

  @IsOptional()
  @Transform(arrayValue)
  @IsArray()
  @ArrayMaxSize(CONTENT_LIST_LIMITS.owners)
  @IsString({ each: true })
  @MaxLength(CONTENT_LIST_LIMITS.ownerId, { each: true })
  ownerId?: string[];

  @IsOptional()
  @Transform(booleanValue)
  @IsBoolean()
  archived?: boolean;

  @IsOptional()
  @Transform(booleanValue)
  @IsBoolean()
  includeDeleted?: boolean;

  @IsOptional()
  @IsIn(CONTENT_SORT_FIELDS)
  sortBy?: ContentSortField;

  @IsOptional()
  @IsIn(LIST_SORT_ORDERS)
  sortOrder?: 'asc' | 'desc';
}

export class CreateContentDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(240)
  title!: string;
}

export class WriteContentDto {
  @IsInt()
  @Min(0)
  @Max(0xffffffff)
  version!: number;

  @IsObject()
  page!: ContentData;
}

export class ChangeContentArchiveDto {
  @IsBoolean()
  archived!: boolean;
}

export class ChangeContentOwnerDto {
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MinLength(1)
  @MaxLength(CONTENT_LIST_LIMITS.ownerId)
  ownerId!: string | null;
}

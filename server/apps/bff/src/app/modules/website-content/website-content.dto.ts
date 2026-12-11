import { BadRequestException } from '@nestjs/common';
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

import type {
  ContentData,
  ContentKind,
  ContentLocale,
  ContentSortField,
  ContentStatus,
} from '@common/interfaces/website-content';

const statuses = ['missing', 'draft', 'published'];

function arrayValue({ value }: { value: unknown }) {
  return Array.isArray(value) ? value : [value];
}

function booleanValue({ value }: { value: unknown }) {
  return value === 'true' ? true : value === 'false' ? false : value;
}

export class ContentLocaleDto {
  @IsIn(['vi', 'en'])
  locale!: ContentLocale;
}

export class PublicContentQueryDto extends ContentLocaleDto {
  @IsIn(['builtin', 'page'])
  kind!: ContentKind;
}

export class ContentListDto extends ContentLocaleDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  page = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 10;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @Transform(arrayValue)
  @IsArray()
  @ArrayMaxSize(3)
  @IsIn(statuses, { each: true })
  viStatus?: ContentStatus[];

  @IsOptional()
  @Transform(arrayValue)
  @IsArray()
  @ArrayMaxSize(3)
  @IsIn(statuses, { each: true })
  enStatus?: ContentStatus[];

  @IsOptional()
  @Transform(arrayValue)
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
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
  @IsIn(['title', 'path', 'ownerName', 'vi', 'en'])
  sortBy?: ContentSortField;

  @IsOptional()
  @IsIn(['asc', 'desc'])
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
  @MaxLength(120)
  ownerId!: string | null;
}

function isText(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length <= max;
}

function isTextRecord(value: unknown) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.entries(value).length <= 100 &&
    Object.entries(value).every(
      ([key, item]) => isText(key, 100) && isText(item, 16000),
    )
  );
}

function isSafeHref(href: string) {
  return (
    !/[\s\\]/.test(href) &&
    ((href.startsWith('/') && !href.startsWith('//')) ||
      (/^https?:\/\//i.test(href) && URL.canParse(href)))
  );
}

export function validateContentData({
  title,
  slug,
  description,
  blocks,
}: ContentData) {
  if (
    !isText(title, 240) ||
    !isText(slug, 120) ||
    !isText(description, 2000) ||
    !Array.isArray(blocks) ||
    blocks.length > 100
  ) {
    throw new BadRequestException('Invalid website content page');
  }

  const ids = new Set<string>();
  const validated = blocks.map((block) => {
    if (
      !block ||
      !isText(block.id, 100) ||
      !block.id ||
      ids.has(block.id) ||
      !isText(block.type, 80) ||
      !block.type ||
      typeof block.hidden !== 'boolean' ||
      !isText(block.title, 1000) ||
      !isText(block.text, 32000) ||
      !isText(block.image, 2048) ||
      !isTextRecord(block.fields) ||
      !Array.isArray(block.items) ||
      block.items.length > 100 ||
      !block.items.every(isTextRecord) ||
      !Array.isArray(block.links) ||
      block.links.length > 100
    ) {
      throw new BadRequestException('Invalid website content block');
    }

    ids.add(block.id);

    const links = block.links.map((link) => {
      if (
        !link ||
        !isText(link.label, 1000) ||
        !isText(link.pageId, 120) ||
        !isText(link.href, 2048) ||
        (link.href && !isSafeHref(link.href)) ||
        (link.href && link.pageId)
      ) {
        throw new BadRequestException('Invalid website content link');
      }

      return { label: link.label, pageId: link.pageId, href: link.href };
    });

    return {
      id: block.id,
      type: block.type,
      hidden: block.hidden,
      title: block.title,
      text: block.text,
      image: block.image,
      fields: block.fields,
      items: block.items,
      links,
    };
  });

  return { title, slug, description, blocks: validated };
}

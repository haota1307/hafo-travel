import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

import {
  TOUR_BLOCK_KINDS,
  TOUR_PAGE_LIMITS,
  TOUR_SLUG_PATTERN,
  TOUR_BLOCK_VARIANTS,
  TOUR_HERO_LAYOUTS,
  TOUR_LAYOUT_LIMITS,
  TOUR_RICH_LINE_STYLES,
} from '@common/constants/tour.constants';

import type { TourPage } from '../../grpc/booking/v1/booking';

function textList(
  maxItems: number = TOUR_PAGE_LIMITS.entries,
  maxLength: number = TOUR_PAGE_LIMITS.text,
) {
  return applyDecorators(
    ApiProperty({ type: [String], maxItems }),
    IsArray(),
    ArrayMaxSize(maxItems),
    IsString({ each: true }),
    MaxLength(maxLength, { each: true }),
  );
}

class TourImageDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^\/public-site\/images\/[a-z0-9_-]+\.webp$/i)
  asset?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  mediaId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  url?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(0xffffffff)
  width?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(0xffffffff)
  height?: number;
}

class CardPropertyDto {
  @ApiProperty()
  @IsString()
  @MaxLength(TOUR_PAGE_LIMITS.title)
  label: string;

  @ApiProperty()
  @IsString()
  @MaxLength(TOUR_PAGE_LIMITS.title)
  detail: string;
}

class InclusionDto {
  @ApiProperty()
  @IsString()
  @MaxLength(TOUR_PAGE_LIMITS.icon)
  icon: string;

  @ApiProperty()
  @IsString()
  @MaxLength(TOUR_PAGE_LIMITS.title)
  label: string;
}

class InclusionColumnDto {
  @ApiProperty({ type: [InclusionDto] })
  @IsArray()
  @ArrayMaxSize(TOUR_PAGE_LIMITS.entries)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => InclusionDto)
  items: InclusionDto[];
}

class TextColumnDto {
  @textList()
  items: string[];
}

class ProgramDto {
  @ApiProperty()
  @IsString()
  @MaxLength(TOUR_PAGE_LIMITS.title)
  checkIn: string;

  @ApiProperty()
  @IsString()
  @MaxLength(TOUR_PAGE_LIMITS.title)
  checkOut: string;

  @textList()
  description: string[];
}

class ScheduleItemDto {
  @ApiProperty()
  @IsString()
  @MaxLength(TOUR_PAGE_LIMITS.title)
  time: string;

  @ApiProperty()
  @IsString()
  @MaxLength(TOUR_PAGE_LIMITS.text)
  description: string;
}

class DayDto {
  @ApiProperty()
  @IsString()
  @MaxLength(TOUR_PAGE_LIMITS.title)
  title: string;

  @ApiProperty()
  @IsString()
  @MaxLength(TOUR_PAGE_LIMITS.text)
  description: string;
}

class FoodDto {
  @textList()
  description: string[];

  @textList()
  meals: string[];

  @textList()
  diets: string[];

  @ApiProperty({ type: [TourImageDto], maxItems: TOUR_PAGE_LIMITS.foodImages })
  @IsArray()
  @ArrayMaxSize(TOUR_PAGE_LIMITS.foodImages)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => TourImageDto)
  images: TourImageDto[];
}

class TeamMemberDto {
  @ApiProperty()
  @IsString()
  @MaxLength(TOUR_PAGE_LIMITS.title)
  name: string;

  @ApiProperty()
  @IsString()
  @MaxLength(TOUR_PAGE_LIMITS.title)
  role: string;

  @textList()
  bio: string[];

  @ApiPropertyOptional({ type: TourImageDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => TourImageDto)
  image?: TourImageDto;
}

class MeetingDto {
  @textList()
  address: string[];

  @textList()
  description: string[];

  @ApiPropertyOptional({ type: TourImageDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => TourImageDto)
  image?: TourImageDto;
}

class TourRichRunDto {
  @ApiProperty({ maxLength: TOUR_LAYOUT_LIMITS.runText })
  @IsString()
  @MaxLength(TOUR_LAYOUT_LIMITS.runText)
  text: string;

  @ApiProperty()
  @IsBoolean()
  bold: boolean;

  @ApiProperty()
  @IsBoolean()
  italic: boolean;

  @ApiProperty({ maxLength: TOUR_LAYOUT_LIMITS.link })
  @IsString()
  @MaxLength(TOUR_LAYOUT_LIMITS.link)
  href: string;
}

class TourRichLineDto {
  @ApiProperty({ enum: TOUR_RICH_LINE_STYLES })
  @IsIn(TOUR_RICH_LINE_STYLES)
  style: string;

  @ApiProperty({
    type: [TourRichRunDto],
    maxItems: TOUR_LAYOUT_LIMITS.runsPerLine,
  })
  @IsArray()
  @ArrayMaxSize(TOUR_LAYOUT_LIMITS.runsPerLine)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => TourRichRunDto)
  runs: TourRichRunDto[];
}

class TourBlockDto {
  @ApiProperty()
  @IsString()
  @MaxLength(36)
  id: string;

  @ApiProperty({ enum: TOUR_BLOCK_KINDS })
  @IsIn(TOUR_BLOCK_KINDS)
  kind: string;

  @ApiProperty()
  @IsBoolean()
  hidden: boolean;

  @ApiProperty()
  @IsString()
  @MaxLength(TOUR_PAGE_LIMITS.title)
  title: string;

  @ApiProperty({ enum: TOUR_BLOCK_VARIANTS })
  @IsIn(TOUR_BLOCK_VARIANTS)
  variant: string;

  @ApiProperty({
    type: [TourRichLineDto],
    maxItems: TOUR_LAYOUT_LIMITS.richLines,
  })
  @IsArray()
  @ArrayMaxSize(TOUR_LAYOUT_LIMITS.richLines)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => TourRichLineDto)
  text: TourRichLineDto[];

  @ApiProperty({
    type: [TourImageDto],
    maxItems: TOUR_LAYOUT_LIMITS.galleryImages,
  })
  @IsArray()
  @ArrayMaxSize(TOUR_LAYOUT_LIMITS.galleryImages)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => TourImageDto)
  images: TourImageDto[];

  @ApiProperty()
  @IsString()
  @MaxLength(TOUR_PAGE_LIMITS.text)
  caption: string;

  @ApiProperty({ type: [DayDto], maxItems: TOUR_PAGE_LIMITS.durationDays })
  @IsArray()
  @ArrayMaxSize(TOUR_PAGE_LIMITS.durationDays)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => DayDto)
  days: DayDto[];
}

class TourLayoutDto {
  @ApiProperty({ enum: TOUR_HERO_LAYOUTS })
  @IsIn(TOUR_HERO_LAYOUTS)
  hero: string;

  @ApiProperty()
  @IsBoolean()
  relatedHidden: boolean;

  @ApiProperty({ type: [TourBlockDto], maxItems: TOUR_LAYOUT_LIMITS.blocks })
  @IsArray()
  @ArrayMaxSize(TOUR_LAYOUT_LIMITS.blocks)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => TourBlockDto)
  blocks: TourBlockDto[];
}

export class TourPageDto implements TourPage {
  @ApiPropertyOptional({ type: [String] })
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  destinationIds: string[] = [];

  @ApiProperty()
  @IsString()
  @MaxLength(TOUR_PAGE_LIMITS.title)
  title: string;

  @ApiProperty()
  @IsString()
  @MaxLength(TOUR_PAGE_LIMITS.text)
  description: string;

  @textList(TOUR_PAGE_LIMITS.entries, TOUR_PAGE_LIMITS.title)
  headline: string[];

  @ApiProperty()
  @IsString()
  @MaxLength(TOUR_PAGE_LIMITS.title)
  locationLabel: string;

  @ApiPropertyOptional({ minimum: 1, maximum: TOUR_PAGE_LIMITS.durationDays })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(TOUR_PAGE_LIMITS.durationDays)
  durationDays?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: TOUR_PAGE_LIMITS.durationNights })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(TOUR_PAGE_LIMITS.durationNights)
  durationNights?: number;

  @ApiProperty()
  @IsString()
  @MaxLength(TOUR_PAGE_LIMITS.title)
  dates: string;

  @ApiProperty()
  @IsString()
  @MaxLength(TOUR_PAGE_LIMITS.title)
  guests: string;

  @ApiProperty({ type: [TourImageDto], maxItems: TOUR_PAGE_LIMITS.images })
  @IsArray()
  @ArrayMaxSize(TOUR_PAGE_LIMITS.images)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => TourImageDto)
  images: TourImageDto[];

  @ApiPropertyOptional({ type: TourImageDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => TourImageDto)
  coverImage?: TourImageDto;

  @textList(TOUR_PAGE_LIMITS.entries, TOUR_PAGE_LIMITS.title)
  cardTitle: string[];

  @ApiProperty({ type: [CardPropertyDto] })
  @IsArray()
  @ArrayMaxSize(TOUR_PAGE_LIMITS.entries)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => CardPropertyDto)
  cardProperties: CardPropertyDto[];

  @textList()
  about: string[];

  @ApiProperty({ type: [InclusionColumnDto] })
  @IsArray()
  @ArrayMaxSize(TOUR_PAGE_LIMITS.columns)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => InclusionColumnDto)
  included: InclusionColumnDto[];

  @textList()
  special: string[];

  @ApiPropertyOptional({ type: ProgramDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ProgramDto)
  program?: ProgramDto;

  @ApiProperty({ type: [ScheduleItemDto] })
  @IsArray()
  @ArrayMaxSize(TOUR_PAGE_LIMITS.entries)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ScheduleItemDto)
  schedule: ScheduleItemDto[];

  @textList()
  scheduleDescription: string[];

  @ApiProperty({ type: [DayDto] })
  @IsArray()
  @ArrayMaxSize(TOUR_PAGE_LIMITS.durationDays)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => DayDto)
  itinerary: DayDto[];

  @ApiPropertyOptional({ type: FoodDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => FoodDto)
  food?: FoodDto;

  @ApiProperty({
    type: [TeamMemberDto],
    maxItems: TOUR_PAGE_LIMITS.teamMembers,
  })
  @IsArray()
  @ArrayMaxSize(TOUR_PAGE_LIMITS.teamMembers)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => TeamMemberDto)
  team: TeamMemberDto[];

  @ApiPropertyOptional({ type: MeetingDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => MeetingDto)
  meeting?: MeetingDto;

  @ApiProperty({ type: [TextColumnDto] })
  @IsArray()
  @ArrayMaxSize(TOUR_PAGE_LIMITS.columns)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => TextColumnDto)
  excluded: TextColumnDto[];

  @textList(TOUR_PAGE_LIMITS.entries, TOUR_PAGE_LIMITS.slug)
  @Matches(TOUR_SLUG_PATTERN, { each: true })
  relatedSlugs: string[];

  @ApiPropertyOptional({ type: TourLayoutDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => TourLayoutDto)
  layout?: TourLayoutDto;
}

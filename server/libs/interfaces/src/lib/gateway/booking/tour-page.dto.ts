import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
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

import type { TourPage } from '../../grpc/booking/v1/booking';

function textList(maxItems = 100, maxLength = 4000) {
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
  @MaxLength(256)
  label: string;

  @ApiProperty()
  @IsString()
  @MaxLength(256)
  detail: string;
}

class InclusionDto {
  @ApiProperty()
  @IsString()
  @MaxLength(64)
  icon: string;

  @ApiProperty()
  @IsString()
  @MaxLength(256)
  label: string;
}

class InclusionColumnDto {
  @ApiProperty({ type: [InclusionDto] })
  @IsArray()
  @ArrayMaxSize(100)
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
  @MaxLength(256)
  checkIn: string;

  @ApiProperty()
  @IsString()
  @MaxLength(256)
  checkOut: string;

  @textList()
  description: string[];
}

class ScheduleItemDto {
  @ApiProperty()
  @IsString()
  @MaxLength(256)
  time: string;

  @ApiProperty()
  @IsString()
  @MaxLength(4000)
  description: string;
}

class DayDto {
  @ApiProperty()
  @IsString()
  @MaxLength(256)
  title: string;

  @ApiProperty()
  @IsString()
  @MaxLength(4000)
  description: string;
}

class FoodDto {
  @textList()
  description: string[];

  @textList()
  meals: string[];

  @textList()
  diets: string[];

  @ApiProperty({ type: [TourImageDto] })
  @IsArray()
  @ArrayMaxSize(100)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => TourImageDto)
  images: TourImageDto[];
}

class TeamMemberDto {
  @ApiProperty()
  @IsString()
  @MaxLength(256)
  name: string;

  @ApiProperty()
  @IsString()
  @MaxLength(256)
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

export class TourPageDto implements TourPage {
  @ApiProperty()
  @IsString()
  @MaxLength(256)
  title: string;

  @ApiProperty()
  @IsString()
  @MaxLength(4000)
  description: string;

  @textList(100, 256)
  headline: string[];

  @ApiProperty()
  @IsString()
  @MaxLength(256)
  locationLabel: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 365 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  durationDays?: number;

  @ApiProperty()
  @IsString()
  @MaxLength(256)
  dates: string;

  @ApiProperty()
  @IsString()
  @MaxLength(256)
  guests: string;

  @ApiProperty({ type: [TourImageDto], maxItems: 4 })
  @IsArray()
  @ArrayMaxSize(4)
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

  @textList(100, 256)
  cardTitle: string[];

  @ApiProperty({ type: [CardPropertyDto] })
  @IsArray()
  @ArrayMaxSize(100)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => CardPropertyDto)
  cardProperties: CardPropertyDto[];

  @textList()
  about: string[];

  @ApiProperty({ type: [InclusionColumnDto] })
  @IsArray()
  @ArrayMaxSize(2)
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
  @ArrayMaxSize(100)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ScheduleItemDto)
  schedule: ScheduleItemDto[];

  @textList()
  scheduleDescription: string[];

  @ApiProperty({ type: [DayDto] })
  @IsArray()
  @ArrayMaxSize(365)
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

  @ApiProperty({ type: [TeamMemberDto] })
  @IsArray()
  @ArrayMaxSize(100)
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
  @ArrayMaxSize(2)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => TextColumnDto)
  excluded: TextColumnDto[];

  @textList(100, 120)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { each: true })
  relatedSlugs: string[];
}

import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsObject,
  IsString,
  IsUrl,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

const linkOptions = {
  protocols: ['http', 'https'],
  require_protocol: true,
  require_tld: false,
  disallow_auth: true,
};

function trim({ value }: { value: unknown }) {
  return typeof value === 'string' ? value.trim() : value;
}

function hasValue(_object: unknown, value: unknown) {
  return value !== '';
}

class SiteSettingsValuesDto {
  @ApiProperty({ minLength: 1, maxLength: 120 })
  @Transform(trim)
  @IsString()
  @Length(1, 120)
  name: string;

  @ApiProperty({ maxLength: 160 })
  @Transform(trim)
  @MaxLength(160)
  taglineVi: string;

  @ApiProperty({ maxLength: 160 })
  @Transform(trim)
  @MaxLength(160)
  taglineEn: string;

  @ApiProperty({ maxLength: 50 })
  @Transform(trim)
  @MaxLength(50)
  phone: string;

  @ApiProperty({ maxLength: 254 })
  @Transform(trim)
  @ValidateIf(hasValue)
  @MaxLength(254)
  @IsEmail()
  email: string;

  @ApiProperty({ maxLength: 500 })
  @Transform(trim)
  @MaxLength(500)
  address: string;

  @ApiProperty({ maxLength: 2048 })
  @Transform(trim)
  @ValidateIf(hasValue)
  @IsUrl(linkOptions)
  mapUrl: string;

  @ApiProperty({ maxLength: 2048 })
  @Transform(trim)
  @ValidateIf(hasValue)
  @IsUrl(linkOptions)
  zaloUrl: string;

  @ApiProperty({ maxLength: 2048 })
  @Transform(trim)
  @ValidateIf(hasValue)
  @IsUrl(linkOptions)
  facebookUrl: string;

  @ApiProperty({ maxLength: 120 })
  @Transform(trim)
  @MaxLength(120)
  titleVi: string;

  @ApiProperty({ maxLength: 120 })
  @Transform(trim)
  @MaxLength(120)
  titleEn: string;

  @ApiProperty({ maxLength: 500 })
  @Transform(trim)
  @MaxLength(500)
  descriptionVi: string;

  @ApiProperty({ maxLength: 500 })
  @Transform(trim)
  @MaxLength(500)
  descriptionEn: string;
}

export class AssistantLimitsDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(1000000)
  guestDailyLimit: number;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(1000000)
  guestPerMinute: number;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(1000000)
  guestIpDailyLimit: number;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(1000000)
  userDailyLimit: number;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(1000000)
  userPerMinute: number;
}

export class UpdateSiteSettingsRequestDto {
  @ApiProperty({ required: false, type: AssistantLimitsDto })
  @ValidateIf((_object, value) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => AssistantLimitsDto)
  assistant?: AssistantLimitsDto;

  @ApiProperty({ minimum: 0, maximum: 4_294_967_294 })
  @IsInt()
  @Min(0)
  @Max(4_294_967_294)
  version: number;

  @ApiProperty({ type: SiteSettingsValuesDto })
  @IsObject()
  @ValidateNested()
  @Type(() => SiteSettingsValuesDto)
  values: SiteSettingsValuesDto;

  @ApiProperty({ description: 'Confirmed media ID or an empty string' })
  @ValidateIf(hasValue)
  @IsUUID('4')
  logoMediaId: string;

  @ApiProperty({ description: 'Confirmed media ID or an empty string' })
  @ValidateIf(hasValue)
  @IsUUID('4')
  faviconMediaId: string;

  @ApiProperty({ description: 'Confirmed media ID or an empty string' })
  @ValidateIf(hasValue)
  @IsUUID('4')
  sharingImageMediaId: string;
}

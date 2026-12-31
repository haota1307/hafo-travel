import { Type } from 'class-transformer';
import {
  IsInt,
  IsUUID,
  IsObject,
  Min,
  Max,
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

class ChatLineDto {
  @IsIn(['user', 'assistant'])
  role!: string;

  @IsString()
  @MaxLength(1800)
  text!: string;
}

class TourSelectionDto {
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  @MaxLength(150)
  slug!: string;

  @IsOptional()
  @IsUUID('4')
  departureId?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2147483647)
  adultCount?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2147483647)
  childCount?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2147483647)
  infantCount?: number;
}

export class AssistantMessageDto {
  @IsIn(['vi', 'en'])
  locale!: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(1200)
  message!: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => TourSelectionDto)
  selection?: TourSelectionDto;
}

export class GuestMessageDto extends AssistantMessageDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => ChatLineDto)
  history?: ChatLineDto[];

  @IsOptional()
  @IsString()
  @MaxLength(4096)
  summary?: string;
}

export class AccountMessageDto extends AssistantMessageDto {
  @IsOptional()
  @IsUUID('4')
  conversationId?: string;
}

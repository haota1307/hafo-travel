import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsISO8601,
  IsObject,
  IsIn,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class KnowledgeKeyDto {
  @Matches(/^[1-9]\d{0,17}$/)
  id!: string;
}

export class KnowledgeSelectionDto extends KnowledgeKeyDto {
  @IsISO8601({ strict: true, strictSeparator: true })
  updatedAt!: string;
}

export class KnowledgeBatchDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ArrayUnique((item: KnowledgeSelectionDto) => item?.id)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => KnowledgeSelectionDto)
  items!: KnowledgeSelectionDto[];
}

export class KnowledgeDraftDto {
  @IsIn(['vi', 'en'])
  locale!: string;

  @IsString()
  @Matches(/\S/u)
  @MaxLength(200)
  title!: string;

  @IsString()
  @Matches(/\S/u)
  @MaxLength(60000)
  content!: string;
}

export class KnowledgeToggleDto {
  @IsBoolean()
  enabled!: boolean;
}

export class KnowledgeQueryDto {
  @IsIn(['vi', 'en'])
  locale!: string;

  @IsString()
  @Matches(/\S/u)
  @MaxLength(400)
  query!: string;
}

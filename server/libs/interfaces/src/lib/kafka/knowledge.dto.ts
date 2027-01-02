import {
  IsIn,
  IsBoolean,
  IsInt,
  Min,
  MaxLength,
  Matches,
} from 'class-validator';

export class KnowledgeChange {
  @IsIn(['page', 'tour'])
  kind: 'page' | 'tour';

  @MaxLength(256)
  @Matches(/\S/)
  key: string;

  @IsIn(['en', 'vi'])
  locale: 'en' | 'vi';

  @IsInt()
  @Min(1)
  version: number;

  @IsBoolean()
  removed: boolean;
}

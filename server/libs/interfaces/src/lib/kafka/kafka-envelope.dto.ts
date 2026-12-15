import {
  IsInt,
  IsISO8601,
  IsObject,
  IsString,
  Matches,
  Min,
  ValidateIf,
} from 'class-validator';

export class KafkaMessageMetadata {
  @IsString()
  @Matches(/\S/)
  messageId!: string;

  @IsString()
  @Matches(/\S/)
  type!: string;

  @IsInt()
  @Min(1)
  version!: number;

  @IsString()
  @Matches(/\S/)
  source!: string;

  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/)
  timestamp!: string;

  @IsString()
  @Matches(/\S/)
  processId!: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @Matches(/\S/)
  correlationId?: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @Matches(/\S/)
  causationId?: string;
}

export class KafkaEnvelopeDto extends KafkaMessageMetadata {
  @IsObject()
  payload!: object;
}

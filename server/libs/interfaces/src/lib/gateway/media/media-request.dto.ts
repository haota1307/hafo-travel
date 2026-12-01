import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, Max, Min } from 'class-validator';

import {
  MEDIA_IMAGE_MIME_TYPES,
  MEDIA_UPLOAD_MAX_BYTES,
} from '@common/constants/media.constants';

export class CreateMediaUploadRequestDto {
  @ApiProperty({ enum: [...MEDIA_IMAGE_MIME_TYPES] })
  @IsIn(MEDIA_IMAGE_MIME_TYPES)
  mimeType: string;

  @ApiProperty({ type: 'integer', minimum: 1, maximum: MEDIA_UPLOAD_MAX_BYTES })
  @IsInt()
  @Min(1)
  @Max(MEDIA_UPLOAD_MAX_BYTES)
  bytes: number;
}

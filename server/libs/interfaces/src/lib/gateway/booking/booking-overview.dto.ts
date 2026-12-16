import { ApiProperty } from '@nestjs/swagger';
import { IsDateString } from 'class-validator';

import { CatalogLocaleQueryDto } from './booking-request.dto';

export class BookingOverviewDto extends CatalogLocaleQueryDto {
  @ApiProperty({ format: 'date-time' })
  @IsDateString({ strict: true })
  from: string;

  @ApiProperty({ format: 'date-time' })
  @IsDateString({ strict: true })
  to: string;
}

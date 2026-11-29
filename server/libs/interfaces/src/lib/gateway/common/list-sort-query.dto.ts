import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';

import {
  LIST_SORT_LOCALES,
  LIST_SORT_ORDERS,
} from '@common/constants/identity-list-sort.constants';

export class ListSortQueryDto {
  @ApiPropertyOptional({ enum: [...LIST_SORT_ORDERS], default: 'asc' })
  @IsOptional()
  @IsIn(LIST_SORT_ORDERS)
  sortOrder?: string;

  @ApiPropertyOptional({ enum: [...LIST_SORT_LOCALES], default: 'vi' })
  @IsOptional()
  @IsIn(LIST_SORT_LOCALES)
  locale?: string;
}

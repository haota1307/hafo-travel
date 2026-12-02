import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsIn,
  IsMongoId,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

import { PERMISSION } from '@common/constants/enum/role.enum';
import { ROLE_LIST_SORT_FIELDS } from '@common/constants/identity-list-sort.constants';
import {
  ROLE_STATUSES,
  ROLE_STATUS_UPDATE_LIMIT,
  type RoleStatus,
} from '@common/constants/role-status.constants';

import { ListSortQueryDto } from '../common/list-sort-query.dto';

function trimDisplayName({ value }: { value: unknown }) {
  return typeof value === 'string' ? value.trim() : value;
}

export class ListRolesQueryDto extends ListSortQueryDto {
  @ApiPropertyOptional({ enum: [...ROLE_LIST_SORT_FIELDS] })
  @IsOptional()
  @IsIn(ROLE_LIST_SORT_FIELDS)
  sortBy?: string;
}

export class SaveRoleRequestDto {
  @ApiProperty({ example: 'operator' })
  @IsString()
  @Matches(/^[a-z][a-z0-9_-]*$/)
  @MaxLength(64)
  name: string;

  @ApiPropertyOptional({ minLength: 1, maxLength: 100 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trimDisplayName)
  @IsString()
  @Length(1, 100)
  displayName?: string;

  @ApiPropertyOptional({
    minLength: 1,
    maxLength: 100,
    example: 'Điều hành tour',
  })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trimDisplayName)
  @IsString()
  @Length(1, 100)
  displayNameVi?: string;

  @ApiPropertyOptional({
    minLength: 1,
    maxLength: 100,
    example: 'Tour operator',
  })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trimDisplayName)
  @IsString()
  @Length(1, 100)
  displayNameEn?: string;

  @ApiProperty()
  @IsString()
  @MaxLength(500)
  description: string;

  @ApiProperty({ enum: PERMISSION, isArray: true })
  @IsArray()
  @ArrayUnique()
  @IsEnum(PERMISSION, { each: true })
  permissions: PERMISSION[];
}

export class PatchRoleRequestDto extends PartialType(
  OmitType(SaveRoleRequestDto, ['permissions']),
  { skipNullProperties: false },
) {
  @ApiPropertyOptional({ enum: PERMISSION, isArray: true })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsArray()
  @ArrayUnique()
  @IsEnum(PERMISSION, { each: true })
  grantPermissions?: PERMISSION[];

  @ApiPropertyOptional({ enum: PERMISSION, isArray: true })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsArray()
  @ArrayUnique()
  @IsEnum(PERMISSION, { each: true })
  revokePermissions?: PERMISSION[];
}

export class SetRolesStatusRequestDto {
  @ApiProperty({
    type: [String],
    minItems: 1,
    maxItems: ROLE_STATUS_UPDATE_LIMIT,
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(ROLE_STATUS_UPDATE_LIMIT)
  @ArrayUnique()
  @IsMongoId({ each: true })
  ids: string[];

  @ApiProperty({ enum: ROLE_STATUSES })
  @IsIn(ROLE_STATUSES)
  status: RoleStatus;
}

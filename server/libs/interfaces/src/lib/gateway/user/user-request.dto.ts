import {
  ApiProperty,
  ApiPropertyOptional,
  IntersectionType,
  OmitType,
  PartialType,
  PickType,
} from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsISO8601,
  IsInt,
  IsMongoId,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

import { ACCOUNT_FULL_NAME_MAX_LENGTH } from '@common/utils/account-name.util';
import {
  ACCOUNT_BATCH_LIMIT,
  ACCOUNT_ID_PATTERN,
  ACCOUNT_STATUSES,
  CUSTOMER_LIST_SORT_FIELDS,
  INTERNAL_USER_LIST_SORT_FIELDS,
} from '@common/constants/identity-list-sort.constants';

import { ListSortQueryDto } from '../common/list-sort-query.dto';

export class CustomerOverviewQueryDto {
  @IsISO8601({ strict: true })
  from: string;

  @IsISO8601({ strict: true })
  to: string;

  @IsISO8601({ strict: true })
  previousFrom: string;

  @IsISO8601({ strict: true })
  previousTo: string;

  @IsIn(['hour', 'day', 'month'])
  granularity: string;
}

export class ListCustomersQueryDto extends ListSortQueryDto {
  @ApiPropertyOptional({ enum: CUSTOMER_LIST_SORT_FIELDS })
  @IsOptional()
  @IsIn(CUSTOMER_LIST_SORT_FIELDS)
  sortBy?: string;

  @ApiPropertyOptional({ enum: ACCOUNT_STATUSES, isArray: true })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? [value] : value,
  )
  @IsArray()
  @ArrayMaxSize(ACCOUNT_STATUSES.length)
  @IsIn(ACCOUNT_STATUSES, { each: true })
  status?: string[];

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(0xffffffff)
  page = 1;

  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: 50 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 10;

  @ApiPropertyOptional({ maxLength: ACCOUNT_FULL_NAME_MAX_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(ACCOUNT_FULL_NAME_MAX_LENGTH)
  search?: string;
}

export class ListInternalUsersQueryDto extends ListSortQueryDto {
  @ApiPropertyOptional({ enum: [...INTERNAL_USER_LIST_SORT_FIELDS] })
  @IsOptional()
  @IsIn(INTERNAL_USER_LIST_SORT_FIELDS)
  sortBy?: string;

  @ApiPropertyOptional({
    type: [String],
    minItems: 1,
    maxItems: ACCOUNT_BATCH_LIMIT,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? [value] : value,
  )
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(ACCOUNT_BATCH_LIMIT)
  @ArrayUnique()
  @Matches(ACCOUNT_ID_PATTERN, { each: true })
  userIds?: string[];
}

export class AccountNameRequestDto {
  @ApiProperty({ minLength: 1, maxLength: ACCOUNT_FULL_NAME_MAX_LENGTH })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(ACCOUNT_FULL_NAME_MAX_LENGTH)
  fullName: string;
}

export class CreateUserRequestDto extends AccountNameRequestDto {
  @ApiProperty()
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({ type: [String], minItems: 1, maxItems: 1 })
  @IsMongoId({ each: true })
  @ArrayMinSize(1)
  @ArrayMaxSize(1)
  @IsArray()
  roles: string[];
}

export class SetUserRolesRequestDto {
  @ApiProperty({ type: [String], minItems: 1, maxItems: 1 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1)
  @IsMongoId({ each: true })
  roles: string[];
}

export class UpdateUserProfileRequestDto extends PartialType(
  AccountNameRequestDto,
  { skipNullProperties: false },
) {
  @ApiPropertyOptional({ maxLength: 10 })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @MaxLength(10)
  birthDate?: string;

  @ApiPropertyOptional({ maxLength: 32 })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @MaxLength(32)
  phoneNumber?: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @MaxLength(500)
  address?: string;
}

export class UpdateInternalProfileRequestDto extends UpdateUserProfileRequestDto {
  @ApiPropertyOptional({
    oneOf: [
      { type: 'string', format: 'uuid' },
      { type: 'string', enum: [''] },
    ],
  })
  @ValidateIf((_, value: unknown) => value !== undefined && value !== '')
  @IsUUID('4')
  avatarMediaId?: string;
}

export class UpdateCustomerProfileRequestDto extends UpdateUserProfileRequestDto {
  @ApiPropertyOptional({ maxLength: 128 })
  @ValidateIf((_, value: unknown) => value !== undefined && value !== '')
  @Matches(ACCOUNT_ID_PATTERN)
  supportStaffId?: string;
}

export class UpdateOwnCustomerProfileRequestDto extends IntersectionType(
  PartialType(AccountNameRequestDto, { skipNullProperties: false }),
  PickType(UpdateInternalProfileRequestDto, ['avatarMediaId'] as const),
) {
  @ApiPropertyOptional({ maxLength: 32 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @MaxLength(32)
  phoneNumber?: string;
}

export class InternalUserInvitationLocaleRequestDto {
  @ApiProperty({ required: false, enum: ['vi', 'en'] })
  @IsOptional()
  @IsIn(['vi', 'en'])
  locale?: string;
}

export class InviteInternalUserRequestDto extends IntersectionType(
  AccountNameRequestDto,
  SetUserRolesRequestDto,
  InternalUserInvitationLocaleRequestDto,
) {
  @ApiProperty()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email: string;
}

export class InviteCustomerRequestDto extends OmitType(
  InviteInternalUserRequestDto,
  ['roles'] as const,
) {}

export class InternalUserStatusRequestDto {
  @ApiProperty()
  @IsBoolean()
  locked: boolean;
}

export class AccountBatchRequestDto {
  @ApiProperty({
    type: [String],
    minItems: 1,
    maxItems: ACCOUNT_BATCH_LIMIT,
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(ACCOUNT_BATCH_LIMIT)
  @ArrayUnique()
  @Matches(ACCOUNT_ID_PATTERN, { each: true })
  userIds: string[];
}

export class AccountsStatusRequestDto extends IntersectionType(
  AccountBatchRequestDto,
  InternalUserStatusRequestDto,
) {}

export class InternalUsersRoleRequestDto extends AccountBatchRequestDto {
  @ApiProperty()
  @IsMongoId()
  roleId: string;
}

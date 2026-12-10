import { ApiProperty } from '@nestjs/swagger';

import { BaseResponseDto } from '../common/base-response.dto';

export class UserResponseDto extends BaseResponseDto {
  @ApiProperty()
  fullName: string;

  @ApiProperty()
  email: string;

  @ApiProperty({ type: [String] })
  roles: string[];
}

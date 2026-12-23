import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsIn,
  IsObject,
  IsOptional,
  IsUUID,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { BookingPassengerDto } from './reservation-request.dto';

export class DepartureManifestBookingDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  id: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  bookingId: string;
}

export class UpdateDeparturePassengerDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  confirmPresentRemoval?: boolean;

  @ApiProperty({ enum: ['add', 'edit', 'replace', 'remove'] })
  @IsIn(['add', 'edit', 'replace', 'remove'])
  action: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf(({ action }, value) => action !== 'add' || value !== undefined)
  @IsUUID('4')
  passengerId?: string;

  @ApiPropertyOptional({ type: BookingPassengerDto })
  @ValidateIf(({ action }, value) => action !== 'remove' || value !== undefined)
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => BookingPassengerDto)
  passenger?: BookingPassengerDto;
}

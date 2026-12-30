import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional } from 'class-validator';

const choices = ['deposit', 'full', 'retry'] as const;

export class CreateCustomerBookingPaymentDto {
  @ApiProperty({ enum: choices })
  @IsIn(choices)
  choice: (typeof choices)[number];
}

export class UpdateCustomerBookingPaymentDto {
  @ApiPropertyOptional({
    description: 'Must be true when switching to full payment',
  })
  @IsOptional()
  @IsBoolean()
  confirmed?: boolean;
}

import { IsUUID, IsInt, IsObject, IsString, Min } from 'class-validator';
import type { ReviseBookingCollectionsRequest } from '../grpc/payment/v1/payment';

export class PaymentAdjustmentResult {
  @IsUUID() bookingId!: string;
  @IsUUID() commandId!: string;
  @IsInt() @Min(1) sequence!: number;
  @IsString() processId!: string;
}

export class PaymentAdjustment extends PaymentAdjustmentResult {
  @IsObject() request!: ReviseBookingCollectionsRequest;
}

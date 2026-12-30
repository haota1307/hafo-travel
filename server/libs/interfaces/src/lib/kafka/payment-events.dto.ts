import {
  Equals,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateIf,
} from 'class-validator';

export class RefundChangedDto {
  @IsOptional()
  @IsString()
  actorUserId?: string;

  @IsUUID()
  refundId: string;

  @IsUUID()
  bookingId: string;

  @IsInt()
  @Min(1)
  amount: number;

  @IsBoolean()
  voided: boolean;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  code?: string;

  @IsOptional()
  @IsIn(['cash', 'transfer'])
  method?: string;

  @IsOptional()
  @IsISO8601({ strict: true, strictSeparator: true })
  occurredAt?: string;

  @IsOptional()
  @Equals(true)
  historyOnly?: true;
}

export class PaymentStatusDto {
  @IsUUID()
  paymentId: string;

  @IsString()
  @IsNotEmpty()
  referenceId: string;

  @IsString()
  @IsNotEmpty()
  collectionId: string;

  @IsInt()
  @Min(1)
  amount: number;

  @Equals('VND')
  currency: 'VND';

  @IsInt()
  @Min(1)
  statusVersion: number;
}

export class PaymentSucceededDto extends PaymentStatusDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  paymentCode?: string;

  @IsOptional() @IsString() @IsNotEmpty() cashHolderId?: string;

  @Equals('SUCCEEDED')
  status: 'SUCCEEDED';

  @IsUUID()
  transactionId: string;

  @IsOptional()
  @Equals(true)
  bookingTransfer?: true;

  @IsOptional()
  @IsUUID()
  cancelledDepartureId?: string;

  @IsOptional()
  @IsISO8601({ strict: true, strictSeparator: true })
  bookingTransferMatchedAt?: string;
}

const cancellationReasons = ['CALLER_REQUEST', 'COLLECTION_PAID'] as const;

export class PaymentCancelledDto extends PaymentStatusDto {
  @Equals('CANCELLED')
  status: 'CANCELLED';

  @IsIn(cancellationReasons)
  reason: (typeof cancellationReasons)[number];
}

const bookingCancellationReasons = [
  'SWITCH_TO_CASH',
  'HOLD_SHORTENED',
  'BOOKING_TOTAL_INCREASED',
  'BOOKING_TOTAL_REDUCED',
  'CASH_VOIDED',
  'BOOKING_CANCELLED',
] as const;

export class PaymentCancelledV2Dto extends PaymentStatusDto {
  @Equals('CANCELLED')
  status: 'CANCELLED';

  @IsIn(bookingCancellationReasons)
  reason: (typeof bookingCancellationReasons)[number];

  @ValidateIf(
    (event: PaymentCancelledV2Dto) =>
      event.reason === 'CASH_VOIDED' || event.transactionId !== undefined,
  )
  @IsUUID()
  transactionId?: string;
}

export class PaymentExpiredDto extends PaymentStatusDto {
  @Equals('EXPIRED')
  status: 'EXPIRED';
}

const reconciliationReasons = [
  'UNDERPAID',
  'OVERPAID',
  'MISSING_CODE',
  'INVALID_CODE',
  'AMBIGUOUS_CODE',
  'CONFLICTING_CODE',
  'UNKNOWN_CODE',
  'ALREADY_PAID',
  'CANCELLED',
  'EXPIRED',
  'ACCOUNT_MISMATCH',
] as const;

export type ReconciliationReason = (typeof reconciliationReasons)[number];

export class PaymentReconciledDto {
  @IsUUID()
  transactionId: string;

  @IsIn(['RESOLVED', 'CONFIRMED'])
  action: 'RESOLVED' | 'CONFIRMED';

  @IsOptional()
  @IsUUID()
  paymentId?: string;
}

export class PaymentReconciliationRequiredDto {
  @IsOptional()
  @IsUUID()
  collectionId?: string;

  @IsUUID()
  transactionId: string;

  @IsString()
  @IsNotEmpty()
  providerTransactionId: string;

  @IsOptional()
  @IsUUID()
  paymentId?: string;

  @IsInt()
  @Min(1)
  amount: number;

  @Equals('VND')
  currency: 'VND';

  @IsIn(reconciliationReasons)
  reason: ReconciliationReason;
}

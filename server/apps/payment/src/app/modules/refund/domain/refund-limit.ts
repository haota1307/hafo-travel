import { ConflictException } from '@nestjs/common';

export function refundLimitVnd(
  bookingStatus: string,
  retainedVnd: number,
  totalVnd: number,
) {
  if (bookingStatus === 'cancelled') {
    return Math.max(0, retainedVnd);
  }
  if (bookingStatus === 'pending' || bookingStatus === 'confirmed') {
    return Math.max(0, retainedVnd - totalVnd);
  }

  return 0;
}

export function requireHistoricalRefundLimit(
  amount: number,
  minimumRetainedVnd: number,
) {
  const limit = Math.max(0, minimumRetainedVnd);

  if (amount > limit) {
    throw new ConflictException(`REFUND_HISTORICAL_LIMIT_EXCEEDED:${limit}`);
  }
}

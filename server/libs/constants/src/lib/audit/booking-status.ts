const booking = {
  source: 'booking',
  target: 'booking',
  module: 'bookings',
} as const;

const statusLabels = {
  booking: { vi: 'Đơn đặt tour', en: 'Booking' },
  status: { vi: 'Trạng thái', en: 'Status' },
  pending: { vi: 'Chờ thanh toán', en: 'Awaiting payment' },
  confirmed: { vi: 'Đã xác nhận', en: 'Confirmed' },
  cancelled: { vi: 'Đã hủy', en: 'Cancelled' },
} as const;

export const bookingStatusActions = {
  'booking.extendHold': {
    ...booking,
    vi: 'Gia hạn giữ chỗ',
    en: 'Extend booking hold',
    fields: { holdExpiresAt: 'id' },
    labels: {
      booking: statusLabels.booking,
      holdExpiresAt: { vi: 'Hạn giữ chỗ', en: 'Hold expires at' },
    },
  },
  'booking.confirm': {
    ...booking,
    vi: 'Xác nhận đơn đặt tour',
    en: 'Confirm booking',
    fields: { status: { before: ['pending'], after: ['confirmed'] } },
    labels: statusLabels,
  },
  'booking.cancel': {
    ...booking,
    vi: 'Hủy đơn đặt tour thủ công',
    en: 'Manually cancel booking',
    fields: {
      status: { before: ['pending', 'confirmed'], after: ['cancelled'] },
    },
    labels: statusLabels,
  },

  'booking.expire': {
    ...booking,
    vi: 'Tự động hủy đơn khi hết hạn giữ chỗ',
    en: 'Automatically cancel expired booking',
    fields: {
      status: { before: ['pending'], after: ['cancelled'] },
      cancellationReason: { after: ['hold_expired'] },
    },
    labels: {
      ...statusLabels,
      cancellationReason: { vi: 'Lý do hủy', en: 'Cancellation reason' },
      hold_expired: { vi: 'Hết hạn giữ chỗ', en: 'Hold expired' },
    },
  },
} as const;

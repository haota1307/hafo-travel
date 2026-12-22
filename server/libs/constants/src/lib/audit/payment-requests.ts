const payment = {
  source: 'payment',
  module: 'payments',
  target: 'payment',
  labels: {
    payment: { vi: 'Yêu cầu thanh toán', en: 'Payment request' },
    status: { vi: 'Trạng thái', en: 'Status' },
    SUCCEEDED: { vi: 'Thành công', en: 'Succeeded' },
    PENDING: { vi: 'Chờ thanh toán', en: 'Pending' },
    CANCELLED: { vi: 'Đã hủy', en: 'Cancelled' },
    EXPIRED: { vi: 'Đã hết hạn', en: 'Expired' },
    reason: { vi: 'Lý do', en: 'Reason' },
    SWITCH_TO_CASH: { vi: 'Đổi sang tiền mặt', en: 'Switched to cash' },
    CALLER_REQUEST: { vi: 'Theo yêu cầu của bên gọi', en: 'Caller request' },
    HOLD_SHORTENED: { vi: 'Rút ngắn hạn giữ chỗ', en: 'Seat hold shortened' },
    BOOKING_CANCELLED: { vi: 'Đơn đặt tour đã hủy', en: 'Booking cancelled' },
    BOOKING_TOTAL_INCREASED: {
      vi: 'Tăng giá trị đơn',
      en: 'Booking total increased',
    },
    BOOKING_TOTAL_REDUCED: {
      vi: 'Giảm giá trị đơn',
      en: 'Booking total reduced',
    },
    COLLECTION_PAID: {
      vi: 'Khoản cần thu đã được thanh toán',
      en: 'Collection paid',
    },
  },
} as const;

export const paymentRequestsActions = {
  'payment.create': {
    ...payment,
    vi: 'Tạo yêu cầu thanh toán',
    en: 'Create payment request',
    fields: { status: { after: ['PENDING', 'SUCCEEDED'] } },
  },
  'payment.reissue': {
    ...payment,
    vi: 'Cấp lại QR',
    en: 'Reissue QR code',
    fields: { status: { after: ['PENDING'] } },
  },
  'payment.voidCash': {
    ...payment,
    vi: 'Hủy thanh toán tiền mặt',
    en: 'Void cash payment',
    fields: { status: { before: ['SUCCEEDED'], after: ['CANCELLED'] } },
  },
  'payment.cancel': {
    ...payment,
    vi: 'Hủy yêu cầu thanh toán',
    en: 'Cancel payment request',
    fields: {
      status: { before: ['PENDING', 'SUCCEEDED'], after: ['CANCELLED'] },
      reason: {
        after: [
          'CALLER_REQUEST',
          'COLLECTION_PAID',
          'HOLD_SHORTENED',
          'BOOKING_TOTAL_INCREASED',
          'BOOKING_TOTAL_REDUCED',
          'SWITCH_TO_CASH',
          'BOOKING_CANCELLED',
        ],
      },
    },
  },
  'payment.expire': {
    ...payment,
    vi: 'Yêu cầu thanh toán hết hạn',
    en: 'Payment request expired',
    fields: { status: { before: ['PENDING'], after: ['EXPIRED'] } },
  },
} as const;

const payment = {
  source: 'payment',
  module: 'payments',
  target: 'payment',
  labels: {
    payment: { vi: 'Yêu cầu thanh toán', en: 'Payment request' },
    status: { vi: 'Trạng thái', en: 'Status' },
    PENDING: { vi: 'Chờ thanh toán', en: 'Pending' },
    CANCELLED: { vi: 'Đã hủy', en: 'Cancelled' },
    EXPIRED: { vi: 'Đã hết hạn', en: 'Expired' },
    reason: { vi: 'Lý do', en: 'Reason' },
    CALLER_REQUEST: { vi: 'Theo yêu cầu của bên gọi', en: 'Caller request' },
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
    fields: { status: { after: ['PENDING'] } },
  },
  'payment.cancel': {
    ...payment,
    vi: 'Hủy yêu cầu thanh toán',
    en: 'Cancel payment request',
    fields: {
      status: { before: ['PENDING'], after: ['CANCELLED'] },
      reason: { after: ['CALLER_REQUEST', 'COLLECTION_PAID'] },
    },
  },
  'payment.expire': {
    ...payment,
    vi: 'Yêu cầu thanh toán hết hạn',
    en: 'Payment request expired',
    fields: { status: { before: ['PENDING'], after: ['EXPIRED'] } },
  },
} as const;

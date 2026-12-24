const transfer = {
  source: 'payment',
  module: 'payments',
  target: 'transaction',
  fields: {
    paymentId: 'id',
    operation: ['SYNC'],
    reason: [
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
    ],
  },
  labels: {
    transaction: { vi: 'Giao dịch nhận tiền', en: 'Incoming transfer' },
    operation: { vi: 'Thao tác', en: 'Operation' },
    SYNC: { vi: 'Đồng bộ giao dịch', en: 'Sync transactions' },
    status: { vi: 'Trạng thái', en: 'Status' },
    MATCHED: { vi: 'Đã khớp', en: 'Matched' },
    RECONCILIATION_REQUIRED: {
      vi: 'Cần đối soát',
      en: 'Reconciliation required',
    },
    paymentId: { vi: 'Mã yêu cầu thanh toán', en: 'Payment request ID' },
    reason: { vi: 'Lý do', en: 'Reason' },
    UNDERPAID: { vi: 'Thanh toán thiếu', en: 'Underpaid' },
    OVERPAID: { vi: 'Thanh toán thừa', en: 'Overpaid' },
    MISSING_CODE: { vi: 'Thiếu mã thanh toán', en: 'Missing payment code' },
    INVALID_CODE: {
      vi: 'Mã thanh toán không hợp lệ',
      en: 'Invalid payment code',
    },
    AMBIGUOUS_CODE: {
      vi: 'Có nhiều mã thanh toán',
      en: 'Multiple payment codes',
    },
    CONFLICTING_CODE: {
      vi: 'Mã thanh toán mâu thuẫn',
      en: 'Conflicting payment code',
    },
    UNKNOWN_CODE: {
      vi: 'Không tìm thấy mã thanh toán',
      en: 'Unknown payment code',
    },
    ALREADY_PAID: { vi: 'Đã thanh toán', en: 'Already paid' },
    CANCELLED: { vi: 'Đã hủy', en: 'Cancelled' },
    EXPIRED: { vi: 'Đã hết hạn', en: 'Expired' },
    ACCOUNT_MISMATCH: { vi: 'Tài khoản không khớp', en: 'Account mismatch' },
  },
} as const;

export const transactionsActions = {
  'transaction.voidCash': {
    ...transfer,
    fields: {
      paymentId: 'id',
      status: { before: ['MATCHED'], after: ['CANCELLED'] },
    },
    vi: 'Hủy phiếu thu tiền mặt',
    en: 'Void cash receipt',
  },
  'transaction.collectCash': {
    ...transfer,
    fields: {
      paymentId: 'id',
      status: { after: ['MATCHED'] },
    },
    vi: 'Ghi nhận tiền mặt',
    en: 'Record cash receipt',
  },
  'transaction.receive': {
    ...transfer,
    fields: {
      ...transfer.fields,
      status: { after: ['MATCHED', 'RECONCILIATION_REQUIRED'] },
    },
    vi: 'Tiếp nhận giao dịch',
    en: 'Receive transfer',
  },
  'transaction.requireReconciliation': {
    ...transfer,
    fields: {
      status: { before: ['MATCHED'], after: ['RECONCILIATION_REQUIRED'] },
      reason: { after: transfer.fields.reason },
      operation: transfer.fields.operation,
    },
    vi: 'Chuyển giao dịch sang cần đối soát',
    en: 'Flag transfer for reconciliation',
  },
  'payment.succeed': {
    vi: 'Thanh toán thành công',
    en: 'Payment succeeded',
    source: 'payment',
    module: 'payments',
    target: 'payment',
    fields: {
      status: {
        before: ['PENDING', 'EXPIRED', 'CANCELLED'],
        after: ['SUCCEEDED'],
      },
    },
    labels: {
      payment: { vi: 'Yêu cầu thanh toán', en: 'Payment request' },
      status: { vi: 'Trạng thái', en: 'Status' },
      PENDING: { vi: 'Chờ thanh toán', en: 'Pending' },
      CANCELLED: { vi: 'Đã hủy', en: 'Cancelled' },
      EXPIRED: { vi: 'Đã hết hạn', en: 'Expired' },
      SUCCEEDED: { vi: 'Thành công', en: 'Succeeded' },
    },
  },
} as const;

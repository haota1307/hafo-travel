const refund = {
  source: 'payment',
  module: 'payments',
  target: 'refund',
  labels: {
    refund: { vi: 'Phiếu hoàn tiền', en: 'Refund receipt' },
    bookingCode: { vi: 'Mã đơn đặt tour', en: 'Booking code' },
    amountVnd: { vi: 'Số tiền hoàn', en: 'Refund amount' },
    paidAt: { vi: 'Thời điểm thực trả', en: 'Refund paid at' },
    status: { vi: 'Trạng thái phiếu', en: 'Receipt status' },
    active: { vi: 'Còn hiệu lực', en: 'Active' },
    voided: { vi: 'Đã hủy', en: 'Voided' },
    attachmentCount: { vi: 'Số chứng từ', en: 'Attachment count' },
  },
} as const;

const refundFields = {
  bookingCode: 'id',
  amountVnd: 'integer',
  paidAt: 'timestamp',
} as const;

export const refundActions = {
  'refund.create': {
    ...refund,
    vi: 'Lập phiếu hoàn tiền',
    en: 'Record refund receipt',
    fields: {
      ...refundFields,
      status: { after: ['active'] },
      attachmentCount: 'integer',
    },
  },
  'refund.appendAttachments': {
    ...refund,
    vi: 'Bổ sung chứng từ hoàn tiền',
    en: 'Add refund attachments',
    fields: { ...refundFields, attachmentCount: 'integer' },
  },
  'refund.removeAttachment': {
    ...refund,
    vi: 'Xóa chứng từ hoàn tiền',
    en: 'Remove refund attachment',
    fields: { ...refundFields, attachmentCount: 'integer' },
  },
  'refund.void': {
    ...refund,
    vi: 'Hủy phiếu hoàn tiền',
    en: 'Void refund receipt',
    fields: {
      ...refundFields,
      status: { before: ['active'], after: ['voided'] },
    },
  },
} as const;

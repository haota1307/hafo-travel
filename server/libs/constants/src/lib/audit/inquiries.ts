import { INQUIRY_STATUSES } from '../inquiry.constants';

const inquiry = {
  source: 'booking',
  target: 'inquiry',
  module: 'inquiries',
  labels: {
    inquiry: { vi: 'Phiếu tư vấn', en: 'Inquiry' },
    status: { vi: 'Trạng thái', en: 'Status' },
    ownerUserId: { vi: 'Người phụ trách', en: 'Owner' },
    ownerName: { vi: 'Tên người phụ trách', en: 'Owner name' },
    followUp: { vi: 'Ngày hẹn', en: 'Follow-up date' },
    note: { vi: 'Ghi chú', en: 'Note' },
    new: { vi: 'Mới', en: 'New' },
    working: { vi: 'Đang xử lý', en: 'In progress' },
    closed: { vi: 'Đã đóng', en: 'Closed' },
  },
} as const;

const fields = {
  status: INQUIRY_STATUSES,
  ownerUserId: 'id',
  followUp: 'changed',
  note: 'changed',
} as const;

export const inquiriesActions = {
  'inquiry.create': {
    ...inquiry,
    vi: 'Tạo phiếu tư vấn',
    en: 'Create inquiry',
    fields: { ...fields, status: { after: INQUIRY_STATUSES } },
  },
  'inquiry.update': {
    ...inquiry,
    vi: 'Cập nhật phiếu tư vấn',
    en: 'Update inquiry',
    fields: { ...fields, ownerName: 'changed' },
  },
  'inquiry.delete': {
    ...inquiry,
    vi: 'Xóa phiếu tư vấn',
    en: 'Delete inquiry',
    fields: {},
  },
} as const;

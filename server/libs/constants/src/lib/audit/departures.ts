import { DEPARTURE_STATUSES } from '../departure.constants';

const departure = {
  source: 'booking',
  target: 'departure',
  module: 'departures',
  labels: {
    departure: { vi: 'Chuyến', en: 'Departure' },
    status: { vi: 'Trạng thái', en: 'Status' },
    open: { vi: 'Mở', en: 'Open' },
    closed: { vi: 'Đóng', en: 'Closed' },
    capacity: { vi: 'Số chỗ', en: 'Capacity' },
    tourId: { vi: 'Hành trình', en: 'Tour' },
    departureDate: { vi: 'Ngày khởi hành', en: 'Departure date' },
    priceVnd: { vi: 'Giá người lớn', en: 'Adult fare' },
    childPriceVnd: { vi: 'Giá trẻ em', en: 'Child fare' },
    infantPriceVnd: { vi: 'Giá em bé', en: 'Infant fare' },
  },
} as const;

export const departuresActions = {
  'departure.create': {
    ...departure,
    vi: 'Tạo chuyến',
    en: 'Create departure',
    fields: { status: { after: DEPARTURE_STATUSES } },
  },
  'departure.update': {
    ...departure,
    vi: 'Sửa chuyến',
    en: 'Edit departure',
    fields: {
      tourId: 'id',
      capacity: 'integer',
      departureDate: 'changed',
      priceVnd: 'changed',
      childPriceVnd: 'changed',
      infantPriceVnd: 'changed',
      status: DEPARTURE_STATUSES,
    },
  },
  'departure.status': {
    ...departure,
    vi: 'Đổi trạng thái chuyến',
    en: 'Change departure status',
    fields: {
      status: { before: DEPARTURE_STATUSES, after: DEPARTURE_STATUSES },
    },
  },
  'departure.delete': {
    ...departure,
    vi: 'Xóa chuyến',
    en: 'Delete departure',
    fields: {},
  },
} as const;

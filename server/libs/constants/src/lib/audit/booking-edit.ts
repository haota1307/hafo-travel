const booking = { vi: 'Đơn đặt tour', en: 'Booking' };
const base = {
  source: 'booking',
  target: 'booking',
  module: 'bookings',
} as const;

const priceFields = {
  childPriceVnd: 'changed',
  infantPriceVnd: 'changed',
  totalVnd: 'changed',
} as const;

const priceLabels = {
  childPriceVnd: { vi: 'Giá trẻ em', en: 'Child price' },
  infantPriceVnd: { vi: 'Giá em bé', en: 'Infant price' },
  totalVnd: { vi: 'Tổng tiền', en: 'Total' },
};

export const bookingEditActions = {
  'booking.contact': {
    ...base,
    vi: 'Sửa thông tin người đặt tour',
    en: 'Update booking contact',
    fields: {
      name: 'changed',
      email: 'changed',
      phoneNumber: 'changed',
      note: 'changed',
    },
    labels: {
      booking,
      name: { vi: 'Tên người đặt', en: 'Contact name' },
      email: { vi: 'Email', en: 'Email' },
      phoneNumber: { vi: 'Số điện thoại', en: 'Phone number' },
      note: { vi: 'Ghi chú', en: 'Note' },
    },
  },

  'booking.passengers': {
    ...base,
    vi: 'Cập nhật hành khách',
    en: 'Update passengers',
    fields: { passengers: 'changed' },
    labels: { booking, passengers: { vi: 'Hành khách', en: 'Passengers' } },
  },
  'booking.counts': {
    ...base,
    vi: 'Đổi số khách',
    en: 'Change passenger counts',
    fields: {
      adultCount: 'integer',
      childCount: 'integer',
      infantCount: 'integer',
      ...priceFields,
    },
    labels: {
      booking,
      adultCount: { vi: 'Số người lớn', en: 'Adults' },
      childCount: { vi: 'Số trẻ em', en: 'Children' },
      infantCount: { vi: 'Số em bé', en: 'Infants' },
      ...priceLabels,
    },
  },
  'booking.price': {
    ...base,
    vi: 'Điều chỉnh giá',
    en: 'Adjust booking price',
    fields: {
      discountVnd: 'changed',
      discountReason: 'changed',
      surchargeVnd: 'changed',
      surchargeReason: 'changed',
      totalVnd: 'changed',
    },
    labels: {
      booking,
      discountVnd: { vi: 'Giảm giá', en: 'Discount' },
      discountReason: { vi: 'Lý do giảm giá', en: 'Discount reason' },
      surchargeVnd: { vi: 'Phụ thu', en: 'Surcharge' },
      surchargeReason: { vi: 'Lý do phụ thu', en: 'Surcharge reason' },
      totalVnd: priceLabels.totalVnd,
    },
  },
  'booking.departure': {
    ...base,
    vi: 'Đổi chuyến',
    en: 'Change departure',
    fields: {
      departureCode: 'id',
      departureDate: 'id',
      tourId: 'id',
      adultPriceVnd: 'changed',
      ...priceFields,
      holdExpiresAt: 'changed',
      guestAgeRules: 'changed',
    },
    labels: {
      booking,
      departureCode: { vi: 'Mã chuyến', en: 'Departure code' },
      departureDate: { vi: 'Ngày khởi hành', en: 'Departure date' },
      tourId: { vi: 'Mã tour', en: 'Tour ID' },
      adultPriceVnd: { vi: 'Giá người lớn', en: 'Adult price' },
      ...priceLabels,
      holdExpiresAt: { vi: 'Hạn giữ chỗ', en: 'Hold expiration' },
      guestAgeRules: { vi: 'Quy định độ tuổi', en: 'Age rules' },
    },
  },
} as const;

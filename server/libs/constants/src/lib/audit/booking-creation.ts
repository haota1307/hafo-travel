export const bookingCreationActions = {
  'booking.create': {
    source: 'booking',
    target: 'booking',
    module: 'bookings',
    vi: 'Tạo đơn đặt tour',
    en: 'Create booking',
    fields: { status: { after: ['pending', 'confirmed'] } },
    labels: {
      booking: { vi: 'Đơn đặt tour', en: 'Booking' },
      status: { vi: 'Trạng thái', en: 'Status' },
      pending: { vi: 'Chờ thanh toán', en: 'Awaiting payment' },
      confirmed: { vi: 'Đã xác nhận', en: 'Confirmed' },
    },
  },
} as const;

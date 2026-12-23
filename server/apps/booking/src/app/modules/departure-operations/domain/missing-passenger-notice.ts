import type {
  DepartureNoticeBooking,
  DepartureNoticeDetails,
} from '@booking/departure-operations/domain/departure-notification';
import {
  bookingDate,
  canCustomerEditPassengers,
} from '@booking/reservation/domain/booking-policy';

export function missingPassengerBookingUrl(
  departure: DepartureNoticeDetails,
  booking: DepartureNoticeBooking,
  origin: string,
  now: Date,
) {
  const locale = booking.locale === 'en' ? 'en' : 'vi';
  const path = `/${locale}/account/bookings/${booking.bookingId}`;
  const request = booking.customerRequest;
  const canEdit = canCustomerEditPassengers(
    {
      status: 'confirmed',
      departureDate: departure.date,
      departureOperationStatus: departure.operationStatus,
      customerRequest:
        request && request.expiresOn > bookingDate(now) ? request : undefined,
    },
    now,
  );

  if (canEdit && URL.canParse(path, origin)) {
    return new URL(path, origin).href;
  }
}

export function composeMissingPassengerNotice(
  departure: DepartureNoticeDetails,
  booking: DepartureNoticeBooking,
  missing: number,
  bookingUrl: string | undefined,
  note: string,
) {
  const en = booking.locale === 'en';
  const title = en ? departure.tourTitleEn : departure.tourTitleVi;
  const date = new Intl.DateTimeFormat(en ? 'en-GB' : 'vi-VN', {
    dateStyle: 'long',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(departure.date));
  const subject = `${en ? 'Passenger details reminder for' : 'Nhắc bổ sung hành khách cho đơn'} ${booking.bookingCode}`;
  const passenger = missing === 1 ? 'passenger' : 'passengers';
  const lines = en
    ? [
        `Hello ${booking.contactName},`,
        `Booking ${booking.bookingCode} · ${title} · ${departure.code}`,
        `Departure date: ${date}`,
        `Your booking is missing details for ${missing} ${passenger}.`,
        bookingUrl
          ? `Open your booking to update the passenger list: ${bookingUrl}`
          : 'Please contact our staff to update the passenger list.',
      ]
    : [
        `Xin chào ${booking.contactName},`,
        `Đơn ${booking.bookingCode} · ${title} · ${departure.code}`,
        `Ngày khởi hành: ${date}`,
        `Đơn của bạn còn thiếu thông tin của ${missing} hành khách.`,
        bookingUrl
          ? `Mở chi tiết đơn để bổ sung danh sách hành khách: ${bookingUrl}`
          : 'Vui lòng liên hệ nhân viên để bổ sung danh sách hành khách.',
      ];

  if (note) {
    lines.push(note);
  }

  return { subject, text: lines.join('\n\n') };
}

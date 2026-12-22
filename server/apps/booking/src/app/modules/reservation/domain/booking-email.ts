import type { TourLocale } from '@common/constants/tour.constants';
import type { Booking } from '@common/interfaces/grpc/booking/v1/booking';

export function bookingHoldEmail(booking: Booking, locale: TourLocale) {
  const deadline = new Intl.DateTimeFormat(
    locale === 'en' ? 'en-GB' : 'vi-VN',
    {
      timeZone: 'Asia/Ho_Chi_Minh',
      dateStyle: 'short',
      timeStyle: 'short',
      hourCycle: 'h23',
    },
  ).format(new Date(booking.holdExpiresAt));

  return locale === 'en'
    ? {
        subject: `Booking ${booking.code} is on hold`,
        text: `Your booking ${booking.code} is held until ${deadline} (Vietnam time). Open your booking to review it and pay.`,
      }
    : {
        subject: `Đã giữ chỗ cho đơn ${booking.code}`,
        text: `Đơn ${booking.code} được giữ chỗ đến ${deadline} (giờ Việt Nam). Mở chi tiết đơn để kiểm tra và thanh toán.`,
      };
}

export function freeBookingEmail(code: string, locale: TourLocale) {
  return locale === 'en'
    ? {
        subject: `Booking ${code} is confirmed`,
        text: `Your booking ${code} is confirmed. No payment is required.`,
      }
    : {
        subject: `Đã xác nhận đơn ${code}`,
        text: `Đơn ${code} đã được xác nhận. Đơn này miễn phí.`,
      };
}

export function bookingPaidEmail(
  code: string,
  paidInFull: boolean,
  locale: TourLocale,
) {
  if (paidInFull) {
    return locale === 'en'
      ? {
          subject: `Booking ${code} is paid in full`,
          text: `We received full payment for booking ${code}. Open your booking to see the payment details.`,
        }
      : {
          subject: `Đã thanh toán đủ đơn ${code}`,
          text: `Chúng tôi đã nhận đủ tiền cho đơn ${code}. Mở chi tiết đơn để xem thông tin thanh toán.`,
        };
  }

  return locale === 'en'
    ? {
        subject: `Deposit received for booking ${code}`,
        text: `We received your deposit for booking ${code}. Open your booking to check the remaining balance.`,
      }
    : {
        subject: `Đã nhận tiền cọc cho đơn ${code}`,
        text: `Chúng tôi đã nhận tiền cọc cho đơn ${code}. Mở chi tiết đơn để kiểm tra số tiền còn lại.`,
      };
}

export function bookingHoldExpiredEmail(code: string, locale: TourLocale) {
  return locale === 'en'
    ? {
        subject: `Booking ${code} was cancelled after its hold expired`,
        text: `The hold for booking ${code} expired and the booking was cancelled. If you already made a transfer, contact customer support from the booking details below. Provide booking code ${code} and your transfer receipt.`,
      }
    : {
        subject: `Đơn ${code} đã hủy do hết hạn giữ chỗ`,
        text: `Đơn ${code} đã bị hủy vì hết hạn giữ chỗ. Nếu đã chuyển tiền, hãy mở chi tiết đơn bên dưới để liên hệ hỗ trợ. Vui lòng cung cấp mã đơn ${code} và chứng từ chuyển khoản.`,
      };
}

export function bookingCancelledEmail(
  code: string,
  paid: boolean,
  locale: TourLocale,
  reason?: string,
) {
  const en = locale === 'en';
  const subject = en ? `Booking ${code} was cancelled` : `Đã hủy đơn ${code}`;
  const result = en
    ? `Booking ${code} has been cancelled.`
    : `Đơn ${code} đã được hủy.`;
  const details = reason ? (en ? `Reason: ${reason}` : `Lý do: ${reason}`) : '';
  const support = paid
    ? en
      ? 'Contact customer support about your refund.'
      : 'Vui lòng liên hệ hỗ trợ về khoản hoàn tiền.'
    : '';

  return {
    subject,
    text: [result, details, support].filter(Boolean).join('\n'),
  };
}

export function bookingDepartureChangedEmail(
  booking: Pick<Booking, 'code' | 'departureCode' | 'departureDate'>,
  priceDifferenceVnd: number,
  locale: TourLocale,
) {
  const en = locale === 'en';
  const language = en ? 'en-GB' : 'vi-VN';
  const departureDate = new Intl.DateTimeFormat(language, {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(booking.departureDate));
  const priceDifference = new Intl.NumberFormat(language, {
    style: 'currency',
    currency: 'VND',
    currencyDisplay: 'code',
    signDisplay: 'exceptZero',
  }).format(priceDifferenceVnd);

  return en
    ? {
        subject: `Departure changed for booking ${booking.code}`,
        text: `Booking ${booking.code} has moved to departure ${booking.departureCode} on ${departureDate}. Price difference: ${priceDifference}.`,
      }
    : {
        subject: `Đã đổi chuyến cho đơn ${booking.code}`,
        text: `Đơn ${booking.code} đã chuyển sang chuyến ${booking.departureCode} ngày ${departureDate}. Chênh lệch giá: ${priceDifference}.`,
      };
}

export function bookingRequestEmail(
  code: string,
  type: 'cancellation' | 'departure_change',
  status: 'rejected' | 'expired',
  locale: TourLocale,
  reason?: string,
) {
  const en = locale === 'en';
  const outcome = {
    rejected: en ? 'declined' : 'đã từ chối',
    expired: en ? 'expired' : 'đã hết hạn',
  }[status];
  const request = {
    cancellation: en ? 'Cancellation request' : 'Yêu cầu hủy',
    departure_change: en ? 'Departure change request' : 'Yêu cầu đổi chuyến',
  }[type];
  const subject = en
    ? `${request} for booking ${code} ${outcome}`
    : `${request} đơn ${code} ${outcome}`;
  const result = en
    ? `Booking ${code} remains unchanged.`
    : `Đơn ${code} được giữ nguyên.`;
  const details = reason ? (en ? `Reason: ${reason}` : `Lý do: ${reason}`) : '';
  const support =
    status === 'expired'
      ? en
        ? 'Contact customer support for help with your request.'
        : 'Vui lòng liên hệ hỗ trợ về yêu cầu của bạn.'
      : '';

  return {
    subject,
    text: [result, details, support].filter(Boolean).join('\n'),
  };
}

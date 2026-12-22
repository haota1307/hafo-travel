import type { TourLocale } from '@common/constants/tour.constants';

export type BookingPaymentReminder = 'hold' | 'departure' | 'balance';

export function bookingPaymentReminderEmail(
  code: string,
  kind: BookingPaymentReminder,
  deadline: Date,
  locale: TourLocale,
) {
  const en = locale === 'en';
  const date = new Intl.DateTimeFormat(en ? 'en-GB' : 'vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(kind === 'departure'
      ? {}
      : { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
  }).format(deadline);
  const message = {
    hold: en
      ? {
          subject: `Payment reminder for booking ${code}: hold expires soon`,
          text: `Your hold expires on ${date} (Vietnam time). Open your booking to review the payment details.`,
        }
      : {
          subject: `Nhắc thanh toán đơn ${code} sắp hết hạn giữ chỗ`,
          text: `Chỗ của bạn được giữ đến ${date} (giờ Việt Nam). Mở chi tiết đơn để xem thông tin thanh toán.`,
        },
    departure: en
      ? {
          subject: `Payment reminder for booking ${code}: departure is approaching`,
          text: `Your trip departs on ${date}. Open your booking to check the amount still due.`,
        }
      : {
          subject: `Nhắc thanh toán đơn ${code} sắp khởi hành`,
          text: `Chuyến đi khởi hành ngày ${date}. Mở chi tiết đơn để kiểm tra số tiền còn thiếu.`,
        },
    balance: en
      ? {
          subject: `Payment reminder for booking ${code}: balance is due soon`,
          text: `Your remaining balance is due on ${date} (Vietnam time). Open your booking to review the payment details.`,
        }
      : {
          subject: `Nhắc thanh toán số dư đơn ${code} sắp đến hạn`,
          text: `Khoản còn lại đến hạn lúc ${date} (giờ Việt Nam). Mở chi tiết đơn để xem thông tin thanh toán.`,
        },
  };

  return message[kind];
}

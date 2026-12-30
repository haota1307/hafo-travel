import { createHash } from 'node:crypto';

import type {
  DepartureNoticeKind,
  DepartureOperationStatus,
} from '@common/constants/departure-operation.constants';
import type {
  Booking,
  DepartureMeeting,
} from '@common/interfaces/grpc/booking/v1/booking';

export type DepartureNoticeBooking = {
  bookingId: string;
  bookingCode: string;
  contactName: string;
  contactEmail: string | null;
  contactPhone: string | null;
  customerUserId: string | null;
  reviewInvited?: boolean;
  locale: string | null;
  outcome?:
    | 'hold_cancelled'
    | 'cancellation_approved'
    | 'change_requested'
    | 'awaiting_choice';
  retainedVnd?: number;
  missingPassengers?: number;
  customerRequest?: Booking['customerRequest'] | null;
};

export type DepartureNoticeDetails = {
  id: string;
  code: string;
  date: string;
  tourTitleVi: string;
  tourTitleEn: string;
  operationStatus: DepartureOperationStatus;
  meetingRevision: number;
  meeting: DepartureMeeting | null;
};

export function departureNoticeFingerprint(...values: unknown[]) {
  return createHash('sha256').update(JSON.stringify(values)).digest('hex');
}

export function departureNoticeUsesMeeting(kind: DepartureNoticeKind) {
  return (
    kind !== 'thank_you' &&
    kind !== 'missing_passengers' &&
    kind !== 'departure_cancelled'
  );
}

export function composeDepartureMeetingNotice(
  kind: Exclude<DepartureNoticeKind, 'missing_passengers'>,
  departure: DepartureNoticeDetails & { meeting: DepartureMeeting },
  booking: DepartureNoticeBooking,
  note: string,
) {
  const { meeting } = departure;
  const en = booking.locale === 'en';
  const title = en ? departure.tourTitleEn : departure.tourTitleVi;
  const locationName = (en && meeting.locationNameEn) || meeting.locationName;
  const directions = (en && meeting.directionsEn) || meeting.directionsVi;
  const changed = kind === 'meeting_change';
  const date = new Intl.DateTimeFormat(en ? 'en-GB' : 'vi-VN', {
    dateStyle: 'long',
    timeZone: 'Asia/Ho_Chi_Minh',
  });

  const subjectPrefix = changed
    ? en
      ? 'Meeting details changed for'
      : 'Thay đổi thông tin tập trung cho đơn'
    : en
      ? 'Departure reminder for'
      : 'Nhắc khởi hành cho đơn';
  const subject = `${subjectPrefix} ${booking.bookingCode}`;
  const lines = en
    ? [
        `Hello ${booking.contactName},`,
        `Booking ${booking.bookingCode} · ${title} · ${departure.code}`,
        `Departure date: ${date.format(new Date(departure.date))}`,
        ...(changed ? ['Please use the updated meeting details below.'] : []),
        `Meeting time: ${meeting.time} on ${date.format(new Date(meeting.date))} (Vietnam time)`,
      ]
    : [
        `Xin chào ${booking.contactName},`,
        `Đơn ${booking.bookingCode} · ${title} · ${departure.code}`,
        `Ngày khởi hành: ${date.format(new Date(departure.date))}`,
        ...(changed
          ? ['Vui lòng sử dụng thông tin tập trung mới dưới đây.']
          : []),
        `Giờ tập trung: ${meeting.time} ngày ${date.format(new Date(meeting.date))} (giờ Việt Nam)`,
      ];

  lines.push(
    `${locationName}\n${meeting.address}`,
    ...(meeting.mapsUrl ? [meeting.mapsUrl] : []),
    ...(directions ? [directions] : []),
    ...(meeting.contactPhone
      ? [`${en ? 'Contact' : 'Liên hệ'}: ${meeting.contactPhone}`]
      : []),
    ...(meeting.notes ? [meeting.notes] : []),
    ...(note ? [note] : []),
  );

  return { subject, text: lines.join('\n\n') };
}

function escapeEmailHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function composeDepartureOutcomeNotice(
  kind: 'departure_cancelled' | 'thank_you',
  departure: DepartureNoticeDetails,
  booking: DepartureNoticeBooking,
  explanation: string,
  origin: string,
  owner: boolean,
) {
  const en = booking.locale === 'en';
  const locale = en ? 'en' : 'vi';
  const title = en ? departure.tourTitleEn : departure.tourTitleVi;
  const date = new Intl.DateTimeFormat(en ? 'en-GB' : 'vi-VN', {
    dateStyle: 'long',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(departure.date));
  const paid = Boolean(booking.retainedVnd);
  const thankYou = kind === 'thank_you';
  const subject = thankYou
    ? (en
        ? 'Thank you for travelling with us · '
        : 'Cảm ơn bạn đã đồng hành cùng chúng tôi · ') + booking.bookingCode
    : (en ? 'Departure cancelled for booking ' : 'Hủy chuyến cho đơn ') +
      booking.bookingCode;
  const lines = [subject, title + ' · ' + date];

  if (!thankYou) {
    lines.push(explanation);

    if (booking.outcome === 'hold_cancelled') {
      lines.push(
        en
          ? 'Your hold was cancelled. Please book another departure.'
          : 'Đơn giữ chỗ đã hủy. Bạn có thể đặt lại chuyến khác.',
      );
    } else if (booking.outcome === 'cancellation_approved') {
      lines.push(
        en
          ? 'Your cancellation request was approved.'
          : 'Yêu cầu hủy đơn của bạn đã được chấp thuận.',
      );

      if (paid) {
        lines.push(
          en
            ? 'Your full refund is pending. Contact us to verify your payment details.'
            : 'Đơn đang chờ hoàn toàn bộ số tiền còn giữ. Vui lòng liên hệ để xác minh thông tin nhận tiền.',
        );
      }
    } else {
      if (booking.outcome === 'change_requested') {
        lines.push(
          en
            ? 'We kept your change request for review. Your new departure is not confirmed.'
            : 'Chúng tôi đã giữ yêu cầu đổi chuyến để kiểm tra. Lịch mới chưa được xác nhận.',
        );
      }

      lines.push(
        paid
          ? en
            ? 'Choose a new departure or a full refund of the remaining payment.'
            : 'Bạn có thể đổi chuyến hoặc nhận lại toàn bộ số tiền còn giữ.'
          : en
            ? 'Choose a new departure or cancel your booking.'
            : 'Bạn có thể đổi chuyến hoặc hủy đơn.',
      );
    }

    if (paid && owner) {
      lines.push(
        (en ? 'Remaining payment: ' : 'Số tiền còn giữ: ') +
          booking.retainedVnd?.toLocaleString(en ? 'en-US' : 'vi-VN') +
          ' VND',
      );
    }
  }

  if (URL.canParse('/' + locale, origin)) {
    const contactUrl = new URL('/' + locale + '/contacts', origin).href;
    const contactLabel = en ? 'Contact us' : 'Liên hệ';

    if (booking.customerUserId) {
      const detailUrl = new URL(
        '/' + locale + '/account/bookings/' + booking.bookingId,
        origin,
      ).href;
      const detailLabel = en
        ? 'Sign in to view your booking'
        : 'Đăng nhập để xem chi tiết đơn';

      if (thankYou && booking.reviewInvited) {
        const reviewLabel = en ? 'Review your trip' : 'Đánh giá hành trình';
        const reviewUrl = detailUrl + '#review';
        const html = [
          ...lines.map((line) => `<p>${escapeEmailHtml(line)}</p>`),
          `<p><a href="${escapeEmailHtml(detailUrl)}">${detailLabel}</a></p>`,
          `<p><a href="${escapeEmailHtml(reviewUrl)}" style="display:inline-block;padding:12px 20px;border-radius:6px;background:#176153;color:#fff;text-decoration:none;font-weight:600">${reviewLabel}</a></p>`,
          `<p><a href="${escapeEmailHtml(contactUrl)}">${contactLabel}</a></p>`,
        ].join('');

        lines.push(
          `${detailLabel}: ${detailUrl}`,
          `${reviewLabel}: ${reviewUrl}`,
          `${contactLabel}: ${contactUrl}`,
        );

        return { subject, text: lines.join('\n\n'), html };
      }

      lines.push(`${detailLabel}: ${detailUrl}`);
    }

    lines.push(`${contactLabel}: ${contactUrl}`);
  } else {
    lines.push(
      en
        ? 'Please call customer support with your booking code.'
        : 'Vui lòng gọi bộ phận chăm sóc khách hàng và cung cấp mã đơn.',
    );
  }

  return { subject, text: lines.join('\n\n') };
}

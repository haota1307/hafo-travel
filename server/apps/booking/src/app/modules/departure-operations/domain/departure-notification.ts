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
  locale: string | null;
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
  return kind !== 'missing_passengers';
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
    `${meeting.locationName}\n${meeting.address}`,
    ...(meeting.mapsUrl ? [meeting.mapsUrl] : []),
    ...(meeting.contactPhone
      ? [`${en ? 'Contact' : 'Liên hệ'}: ${meeting.contactPhone}`]
      : []),
    ...(meeting.notes ? [meeting.notes] : []),
    ...(note ? [note] : []),
  );

  return { subject, text: lines.join('\n\n') };
}

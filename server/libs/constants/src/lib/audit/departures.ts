import { DEPARTURE_ATTENDANCE_STATUSES } from '../departure-operation.constants';
import { DEPARTURE_STATUSES } from '../departure.constants';

const departure = {
  source: 'booking',
  target: 'departure',
  module: 'departures',
  labels: {
    confirmedAbsentCount: {
      vi: 'Số người xác nhận vắng',
      en: 'Confirmed absences',
    },
    reopenReason: { vi: 'Lý do mở lại', en: 'Reopening reason' },
    attendanceRow: { vi: 'Mã dòng điểm danh', en: 'Attendance row key' },
    attendanceStatus: { vi: 'Kết quả điểm danh', en: 'Attendance status' },
    unmarked: { vi: 'Chưa điểm danh', en: 'Unmarked' },
    present: { vi: 'Có mặt', en: 'Present' },
    absent: { vi: 'Vắng mặt', en: 'Absent' },
    departure: { vi: 'Chuyến', en: 'Departure' },
    status: { vi: 'Trạng thái', en: 'Status' },
    open: { vi: 'Mở', en: 'Open' },
    closed: { vi: 'Đóng', en: 'Closed' },
    capacity: { vi: 'Số chỗ', en: 'Capacity' },
    operationStatus: { vi: 'Trạng thái điều hành', en: 'Operation status' },
    preparing: { vi: 'Chuẩn bị', en: 'Preparing' },
    gathering: { vi: 'Đang tập trung', en: 'Gathering' },
    completed: { vi: 'Đã hoàn thành', en: 'Completed' },
    departed: { vi: 'Đã khởi hành', en: 'Departed' },
    notificationId: { vi: 'Mã thông báo', en: 'Notification ID' },
    notificationKind: { vi: 'Loại thư', en: 'Email type' },
    notificationStatus: { vi: 'Trạng thái gửi', en: 'Delivery status' },
    manual_reminder: { vi: 'Nhắc khởi hành', en: 'Departure reminder' },
    automatic_reminder: {
      vi: 'Nhắc khởi hành tự động',
      en: 'Automatic departure reminder',
    },
    meeting_change: {
      vi: 'Báo thay đổi thông tin tập trung',
      en: 'Meeting change notice',
    },
    thank_you: { vi: 'Thư cảm ơn', en: 'Thank-you email' },
    departure_cancelled: {
      vi: 'Thông báo hủy chuyến',
      en: 'Departure cancellation',
    },
    missing_passengers: {
      vi: 'Nhắc bổ sung hành khách',
      en: 'Missing passenger details reminder',
    },
    pending: { vi: 'Chờ gửi', en: 'Pending' },
    sent: { vi: 'Đã gửi', en: 'Sent' },
    failed: { vi: 'Thất bại', en: 'Failed' },
    cancelled: { vi: 'Hủy do thông tin cũ', en: 'Cancelled as outdated' },
    operatorId: { vi: 'Người phụ trách', en: 'Assigned operator' },
    tourId: { vi: 'Hành trình', en: 'Tour' },
    departureDate: { vi: 'Ngày khởi hành', en: 'Departure date' },
    meetingAt: { vi: 'Giờ tập trung', en: 'Meeting time' },
    locationName: { vi: 'Tên địa điểm', en: 'Location name' },
    address: { vi: 'Địa chỉ tập trung', en: 'Meeting address' },
    mapsUrl: { vi: 'Liên kết Google Maps', en: 'Google Maps link' },
    contactPhone: { vi: 'Số điện thoại liên hệ', en: 'Contact phone' },
    notes: { vi: 'Lưu ý tập trung', en: 'Meeting notes' },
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
  'departure.assign_operator': {
    ...departure,
    vi: 'Đổi người phụ trách chuyến',
    en: 'Change assigned departure operator',
    fields: { operatorId: 'id' },
  },
  'departure.meeting': {
    ...departure,
    vi: 'Cập nhật thông tin tập trung',
    en: 'Update meeting details',
    fields: {
      meetingAt: 'timestamp',
      locationName: 'changed',
      address: 'changed',
      mapsUrl: 'changed',
      contactPhone: 'changed',
      notes: 'changed',
    },
  },
  'departure.start_gathering': {
    ...departure,
    vi: 'Bắt đầu tập trung',
    en: 'Start gathering',
    fields: {
      operationStatus: { before: ['preparing'], after: ['gathering'] },
    },
  },
  'departure.complete': {
    ...departure,
    vi: 'Xác nhận kết thúc chuyến',
    en: 'Complete trip',
    fields: { operationStatus: { before: ['departed'], after: ['completed'] } },
  },
  'departure.confirm': {
    ...departure,
    vi: 'Xác nhận khởi hành',
    en: 'Confirm departure',
    fields: {
      operationStatus: { before: ['gathering'], after: ['departed'] },
      status: DEPARTURE_STATUSES,
      confirmedAbsentCount: 'integer',
    },
  },
  'departure.cancel': {
    ...departure,
    vi: 'Hủy chuyến',
    en: 'Cancel departure',
    fields: {
      operationStatus: {
        before: ['preparing', 'gathering'],
        after: ['cancelled'],
      },
      status: DEPARTURE_STATUSES,
    },
  },
  'departure.reopen': {
    ...departure,
    vi: 'Mở lại chuyến',
    en: 'Reopen departure',
    fields: {
      operationStatus: {
        before: ['departed', 'completed'],
        after: ['gathering', 'departed'],
      },
      reopenReason: 'changed',
    },
  },
  'departure.notification': {
    ...departure,
    vi: 'Thông báo khởi hành',
    en: 'Departure notification',
    fields: {
      notificationId: 'id',
      notificationKind: {
        after: [
          'manual_reminder',
          'automatic_reminder',
          'meeting_change',
          'thank_you',
          'departure_cancelled',
          'missing_passengers',
        ],
      },
      notificationStatus: { after: ['pending', 'sent', 'failed', 'cancelled'] },
    },
  },
  'departure.attendance': {
    ...departure,
    vi: 'Cập nhật điểm danh',
    en: 'Update attendance',
    fields: {
      attendanceRow: 'id',
      attendanceStatus: DEPARTURE_ATTENDANCE_STATUSES,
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

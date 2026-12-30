const meetingPoint = {
  source: 'booking',
  target: 'meeting_point',
  module: 'departures',
  fields: {
    nameVi: 'catalogText',
    nameEn: 'catalogText',
    address: 'catalogText',
    mapsUrl: 'catalogText',
    directionsVi: 'catalogText',
    directionsEn: 'catalogText',
    active: ['true', 'false'],
  },
  labels: {
    meeting_point: { vi: 'Điểm tập trung', en: 'Meeting point' },
    nameVi: { vi: 'Tên tiếng Việt', en: 'Vietnamese name' },
    nameEn: { vi: 'Tên tiếng Anh', en: 'English name' },
    address: { vi: 'Địa chỉ', en: 'Address' },
    mapsUrl: { vi: 'Liên kết Google Maps', en: 'Google Maps link' },
    directionsVi: { vi: 'Hướng dẫn tiếng Việt', en: 'Vietnamese directions' },
    directionsEn: { vi: 'Hướng dẫn tiếng Anh', en: 'English directions' },
    active: { vi: 'Trạng thái', en: 'Status' },
    true: { vi: 'Hoạt động', en: 'Active' },
    false: { vi: 'Đã ngừng sử dụng', en: 'Inactive' },
  },
} as const;

export const meetingPointActions = {
  'meeting_point.create': {
    ...meetingPoint,
    vi: 'Tạo điểm tập trung',
    en: 'Create meeting point',
  },
  'meeting_point.update': {
    ...meetingPoint,
    vi: 'Cập nhật điểm tập trung',
    en: 'Update meeting point',
  },
  'meeting_point.delete': {
    ...meetingPoint,
    vi: 'Xóa điểm tập trung',
    en: 'Delete meeting point',
  },
} as const;

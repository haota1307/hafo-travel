const tour = {
  source: 'booking',
  target: 'tour',
  module: 'tours',
  labels: {
    agePolicyId: { vi: 'Mã chính sách độ tuổi', en: 'Age policy ID' },
    agePolicySource: { vi: 'Chính sách đã áp dụng', en: 'Applied age policy' },
    childMinAge: { vi: 'Tuổi tối thiểu của trẻ em', en: 'Minimum child age' },
    adultMinAge: {
      vi: 'Tuổi tối thiểu của người lớn',
      en: 'Minimum adult age',
    },
    tour: { vi: 'Hành trình', en: 'Tour' },
    locale: { vi: 'Ngôn ngữ', en: 'Language' },
    vi: { vi: 'Tiếng Việt', en: 'Vietnamese' },
    en: { vi: 'Tiếng Anh', en: 'English' },
    version: { vi: 'Phiên bản', en: 'Version' },
  },
} as const;

const pageFields = { locale: ['vi', 'en'], version: 'integer' } as const;

const destination = {
  source: 'booking',
  target: 'destination',
  module: 'tours',
  fields: {
    nameVi: 'catalogText',
    nameEn: 'catalogText',
    description: 'catalogText',
    active: ['true', 'false'],
    mediaId: 'id',
  },
  labels: {
    destination: { vi: 'Điểm đến', en: 'Destination' },
    nameVi: { vi: 'Tên tiếng Việt', en: 'Vietnamese name' },
    nameEn: { vi: 'Tên tiếng Anh', en: 'English name' },
    description: { vi: 'Mô tả', en: 'Description' },
    active: { vi: 'Trạng thái', en: 'Status' },
    true: { vi: 'Hoạt động', en: 'Active' },
    false: { vi: 'Đã ngừng sử dụng', en: 'Inactive' },
    mediaId: { vi: 'Mã ảnh đại diện', en: 'Cover image ID' },
  },
} as const;

export const toursActions = {
  'destination.create': {
    ...destination,
    vi: 'Tạo điểm đến',
    en: 'Create destination',
  },
  'destination.update': {
    ...destination,
    vi: 'Cập nhật điểm đến',
    en: 'Update destination',
  },
  'destination.delete': {
    ...destination,
    vi: 'Xóa điểm đến',
    en: 'Delete destination',
  },
  'tour.draft': {
    ...tour,
    vi: 'Lưu bản nháp hành trình',
    en: 'Save tour draft',
    draft: true,
    fields: pageFields,
  },
  'tour.publish': {
    ...tour,
    vi: 'Đăng hành trình',
    en: 'Publish tour',
    fields: pageFields,
  },
  'tour.ageRules': {
    ...tour,
    vi: 'Thay đổi mốc tuổi hành trình',
    en: 'Change tour age rules',
    fields: {
      childMinAge: 'integer',
      adultMinAge: 'integer',
      agePolicyId: 'id',
      agePolicySource: 'changed',
    },
  },
  'tour.delete': {
    ...tour,
    vi: 'Xóa hành trình',
    en: 'Delete tour',
    fields: {},
  },
  'tour.create': {
    ...tour,
    vi: 'Tạo hành trình',
    en: 'Create tour',
    fields: pageFields,
  },
} as const;

const tour = {
  source: 'booking',
  target: 'tour',
  module: 'tours',
  labels: {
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

export const toursActions = {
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
    fields: { childMinAge: 'integer', adultMinAge: 'integer' },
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

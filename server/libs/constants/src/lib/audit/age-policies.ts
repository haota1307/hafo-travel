const agePolicy = {
  source: 'booking',
  target: 'agePolicy',
  module: 'tours',
  fields: {
    name: 'catalogText',
    childMinAge: 'integer',
    adultMinAge: 'integer',
    active: ['true', 'false'],
  },
  labels: {
    agePolicy: { vi: 'Chính sách độ tuổi', en: 'Age policy' },
    name: { vi: 'Tên chính sách', en: 'Policy name' },
    childMinAge: { vi: 'Tuổi tối thiểu của trẻ em', en: 'Minimum child age' },
    adultMinAge: {
      vi: 'Tuổi tối thiểu của người lớn',
      en: 'Minimum adult age',
    },
    active: { vi: 'Trạng thái', en: 'Status' },
    true: { vi: 'Hoạt động', en: 'Active' },
    false: { vi: 'Đã ngừng sử dụng', en: 'Inactive' },
  },
} as const;

export const agePolicyActions = {
  'agePolicy.create': {
    ...agePolicy,
    vi: 'Tạo chính sách độ tuổi',
    en: 'Create age policy',
  },
  'agePolicy.update': {
    ...agePolicy,
    vi: 'Cập nhật chính sách độ tuổi',
    en: 'Update age policy',
  },
  'agePolicy.setDefault': {
    ...agePolicy,
    vi: 'Đặt chính sách độ tuổi mặc định',
    en: 'Set default age policy',
    fields: { policyId: 'id', name: 'catalogText' },
    labels: {
      ...agePolicy.labels,
      policyId: { vi: 'Mã chính sách', en: 'Policy ID' },
    },
  },
  'agePolicy.delete': {
    ...agePolicy,
    vi: 'Xóa chính sách độ tuổi',
    en: 'Delete age policy',
  },
} as const;

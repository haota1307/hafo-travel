const page = {
  source: 'identity',
  target: 'page',
  module: 'content',
  fields: {},
  labels: {
    page: { vi: 'Trang nội dung', en: 'Content page' },
    ownerId: { vi: 'Mã người phụ trách', en: 'Owner ID' },
    locale: { vi: 'Ngôn ngữ', en: 'Language' },
    version: { vi: 'Phiên bản', en: 'Version' },
    vi: { vi: 'Tiếng Việt', en: 'Vietnamese' },
    en: { vi: 'Tiếng Anh', en: 'English' },
  },
} as const;

const localized = {
  ...page,
  fields: { locale: ['vi', 'en'], version: 'integer' },
} as const;

export const contentActions = {
  'page.draft': {
    ...localized,
    vi: 'Lưu bản nháp trang',
    en: 'Save page draft',
    draft: true,
  },
  'page.publish': { ...localized, vi: 'Đăng trang', en: 'Publish page' },
  'page.unpublish': {
    ...page,
    vi: 'Gỡ đăng trang',
    en: 'Unpublish page',
    fields: { locale: ['vi', 'en'] },
  },
  'page.archive': { ...page, vi: 'Xóa mềm trang', en: 'Archive page' },
  'page.restore': { ...page, vi: 'Khôi phục trang', en: 'Restore page' },
  'page.owner': {
    ...page,
    vi: 'Đổi người phụ trách trang',
    en: 'Change page owner',
    fields: { ownerId: 'id' },
  },
  'page.create': { ...page, vi: 'Tạo trang', en: 'Create page' },
} as const;

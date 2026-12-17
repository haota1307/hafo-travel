export const mediaActions = {
  'image.confirm': {
    vi: 'Xác nhận ảnh',
    en: 'Confirm image',
    source: 'media',
    target: 'image',
    module: 'media',
    fields: { status: { before: ['pending'], after: ['ready'] } },
    labels: {
      image: { vi: 'Ảnh', en: 'Image' },
      status: { vi: 'Trạng thái', en: 'Status' },
      pending: { vi: 'Chờ xác nhận', en: 'Pending confirmation' },
      ready: { vi: 'Sẵn sàng', en: 'Ready' },
    },
  },
} as const;

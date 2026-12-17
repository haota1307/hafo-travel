const emailResult = {
  source: 'identity',
  module: 'email',
  target: 'emailRequest',
  fields: { purpose: ['verify-email', 'verify-google', 'accept-invitation'] },
  labels: {
    emailRequest: { vi: 'Yêu cầu gửi email', en: 'Email request' },
    purpose: { vi: 'Loại email', en: 'Email type' },
    'verify-email': { vi: 'Xác minh đăng ký', en: 'Registration verification' },
    'verify-google': { vi: 'Xác nhận Google', en: 'Google confirmation' },
    'accept-invitation': { vi: 'Lời mời', en: 'Invitation' },
  },
} as const;

export const emailActions = {
  'email.failed': { ...emailResult, vi: 'Gửi thất bại', en: 'Sending failed' },
  'email.sent': { ...emailResult, vi: 'Đã gửi', en: 'Sent' },
} as const;

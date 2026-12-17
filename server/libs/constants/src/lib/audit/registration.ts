const invitation = {
  source: 'identity',
  module: 'accounts',
  target: 'user',
  fields: { audience: ['internal', 'customer'] },
  labels: {
    user: { vi: 'Tài khoản', en: 'Account' },
    audience: { vi: 'Loại tài khoản', en: 'Account type' },
    internal: { vi: 'Nhân viên', en: 'Staff' },
    customer: { vi: 'Khách hàng', en: 'Customer' },
  },
} as const;

export const registrationActions = {
  'registration.request': {
    vi: 'Yêu cầu đăng ký',
    en: 'Request registration',
    source: 'identity',
    module: 'accounts',
    target: 'registration',
    fields: {},
    labels: {
      registration: { vi: 'Yêu cầu đăng ký', en: 'Registration request' },
    },
  },
  'registration.verify': {
    vi: 'Xác minh và tạo tài khoản',
    en: 'Verify and create account',
    source: 'identity',
    module: 'accounts',
    target: 'user',
    fields: { requestId: 'id' },
    labels: {
      user: { vi: 'Tài khoản', en: 'Account' },
      requestId: { vi: 'Mã yêu cầu đăng ký', en: 'Registration request ID' },
    },
  },
  'invitation.create': {
    ...invitation,
    vi: 'Tạo tài khoản bằng lời mời',
    en: 'Create account by invitation',
    fields: { ...invitation.fields, roleId: 'id' },
    labels: {
      ...invitation.labels,
      roleId: { vi: 'Mã vai trò', en: 'Role ID' },
    },
  },
  'invitation.resend': {
    ...invitation,
    vi: 'Gửi lại lời mời',
    en: 'Resend invitation',
  },
  'invitation.accept': {
    ...invitation,
    vi: 'Chấp nhận lời mời',
    en: 'Accept invitation',
  },
} as const;

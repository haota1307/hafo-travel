const account = {
  source: 'identity',
  target: 'user',
  module: 'accounts',
  fields: {},
  labels: { user: { vi: 'Tài khoản', en: 'Account' } },
} as const;

export const sessionsActions = {
  'password.reset': {
    ...account,
    vi: 'Đặt lại mật khẩu',
    en: 'Reset password',
  },
  'google.create': {
    ...account,
    vi: 'Tạo tài khoản qua Google',
    en: 'Create account with Google',
  },
  'google.link': {
    ...account,
    vi: 'Liên kết tài khoản Google',
    en: 'Link Google account',
  },
  'session.login': { ...account, vi: 'Đăng nhập', en: 'Sign in' },
  'session.logout': { ...account, vi: 'Đăng xuất', en: 'Sign out' },
} as const;

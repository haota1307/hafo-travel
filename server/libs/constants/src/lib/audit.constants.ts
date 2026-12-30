import { registrationActions } from './audit/registration';
import { sessionsActions } from './audit/sessions';
import { emailActions } from './audit/email';
import { settingsActions } from './audit/settings';
import { contentActions } from './audit/content';
import { mediaActions } from './audit/media';
import { inquiriesActions } from './audit/inquiries';
import { agePolicyActions } from './audit/age-policies';
import { toursActions } from './audit/tours';
import { meetingPointActions } from './audit/meeting-points';
import { departuresActions } from './audit/departures';
import { bookingCreationActions } from './audit/booking-creation';
import { bookingEditActions } from './audit/booking-edit';
import { bookingStatusActions } from './audit/booking-status';
import { paymentRequestsActions } from './audit/payment-requests';
import { transactionsActions } from './audit/transactions';
import { reconciliationActions } from './audit/reconciliation';
import { refundActions } from './audit/refunds';

export const AUDIT_ACTOR_TYPES = [
  'staff',
  'customer',
  'guest',
  'system',
  'unclassified',
] as const;

export const AUDIT_MODULES = [
  'roles',
  'accounts',
  'email',
  'settings',
  'content',
  'media',
  'inquiries',
  'tours',
  'departures',
  'bookings',
  'payments',
] as const;

export type AuditLabel = { vi: string; en: string };

type AuditTransition = {
  before?: readonly string[];
  after: readonly string[];
};

type AuditFieldRule =
  | readonly string[]
  | 'id'
  | 'integer'
  | 'timestamp'
  | 'changed'
  | 'catalogText'
  | 'sagaReason'
  | AuditTransition;

export type AuditActionDefinition = AuditLabel & {
  source: 'identity' | 'booking' | 'media' | 'payment';
  module: (typeof AUDIT_MODULES)[number];
  target: string;
  draft?: boolean;
  fields?: Record<string, AuditFieldRule>;
  labels?: Record<string, AuditLabel>;
};

const saga = {
  source: 'booking',
  module: 'bookings',
  target: 'saga',
  fields: {
    step: 'id',
    direction: ['execute', 'compensate'],
    reason: 'sagaReason',
    outcome: ['scheduled', 'unknown', 'failed', 'succeeded'],
  },
  labels: {
    saga: { vi: 'Saga', en: 'Saga' },
    step: { vi: 'Bước', en: 'Step' },
    direction: { vi: 'Chiều xử lý', en: 'Direction' },
    reason: { vi: 'Lý do', en: 'Reason' },
    outcome: { vi: 'Kết quả', en: 'Outcome' },
    execute: { vi: 'Thực hiện', en: 'Execute' },
    compensate: { vi: 'Bù trừ', en: 'Compensate' },
    scheduled: { vi: 'Đã lên lịch', en: 'Scheduled' },
    succeeded: { vi: 'Thành công', en: 'Succeeded' },
    failed: { vi: 'Thất bại', en: 'Failed' },
    unknown: { vi: 'Chưa rõ', en: 'Unknown' },
  },
} as const;

const actions = {
  'saga.retry': { ...saga, vi: 'Thử lại bước Saga', en: 'Retry saga step' },
  'saga.verify': {
    ...saga,
    vi: 'Tra cứu kết quả Saga',
    en: 'Verify saga outcome',
  },
  'saga.confirm': {
    ...saga,
    vi: 'Xác nhận kết quả Saga',
    en: 'Confirm saga outcome',
  },
  'role.create': {
    vi: 'Tạo vai trò',
    en: 'Create role',
    source: 'identity',
    target: 'role',
    module: 'roles',
  },
  'role.update': {
    vi: 'Cập nhật vai trò',
    en: 'Update role',
    source: 'identity',
    target: 'role',
    module: 'roles',
  },
  'role.delete': {
    vi: 'Xóa vai trò',
    en: 'Delete role',
    source: 'identity',
    target: 'role',
    module: 'roles',
  },
  'user.create': {
    vi: 'Tạo tài khoản',
    en: 'Create account',
    source: 'identity',
    target: 'user',
    module: 'accounts',
  },
  'user.update': {
    vi: 'Sửa thông tin',
    en: 'Edit information',
    source: 'identity',
    target: 'user',
    module: 'accounts',
  },
  'user.assign_roles': {
    vi: 'Đổi vai trò',
    en: 'Change role',
    source: 'identity',
    target: 'user',
    module: 'accounts',
  },
  'user.lock': {
    vi: 'Khóa tài khoản',
    en: 'Lock account',
    source: 'identity',
    target: 'user',
    module: 'accounts',
  },
  'user.unlock': {
    vi: 'Mở khóa tài khoản',
    en: 'Unlock account',
    source: 'identity',
    target: 'user',
    module: 'accounts',
  },
  'user.delete': {
    vi: 'Xóa tài khoản',
    en: 'Delete account',
    source: 'identity',
    target: 'user',
    module: 'accounts',
  },
  ...registrationActions,
  ...sessionsActions,
  ...emailActions,
  ...settingsActions,
  ...contentActions,
  ...mediaActions,
  ...inquiriesActions,
  ...agePolicyActions,
  ...toursActions,
  ...meetingPointActions,
  ...departuresActions,
  ...bookingCreationActions,
  ...bookingEditActions,
  ...bookingStatusActions,
  ...paymentRequestsActions,
  ...transactionsActions,
  ...reconciliationActions,
  ...refundActions,
} as const satisfies Record<string, AuditActionDefinition>;

export type AuditAction = keyof typeof actions;

export const AUDIT_ACTIONS: Record<AuditAction, AuditActionDefinition> =
  actions;

export const AUDIT_ACTION_TARGETS = Object.fromEntries(
  Object.entries(actions).map(([action, { target }]) => [action, target]),
) as Record<AuditAction, string>;

export const AUDIT_LIST_SORT_FIELDS = [
  'action',
  'target',
  'actor',
  'time',
] as const;

export type AuditListSortField = (typeof AUDIT_LIST_SORT_FIELDS)[number];

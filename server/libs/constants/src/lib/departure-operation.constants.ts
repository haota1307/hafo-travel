export const DEPARTURE_OPERATION_STATUSES = [
  'preparing',
  'gathering',
  'departed',
  'completed',
  'cancelled',
] as const;

export const DEPARTURE_ATTENDANCE_STATUSES = [
  'unmarked',
  'present',
  'absent',
] as const;

export type DepartureAttendanceStatus =
  (typeof DEPARTURE_ATTENDANCE_STATUSES)[number];

export type DepartureOperationStatus =
  (typeof DEPARTURE_OPERATION_STATUSES)[number];

export const MANUAL_DEPARTURE_NOTICE_KINDS = [
  'manual_reminder',
  'meeting_change',
  'missing_passengers',
] as const;

export type ManualDepartureNoticeKind =
  (typeof MANUAL_DEPARTURE_NOTICE_KINDS)[number];

export type DepartureNoticeKind =
  | ManualDepartureNoticeKind
  | 'automatic_reminder'
  | 'departure_cancelled'
  | 'thank_you';

export const DEPARTURE_CANCELLATION_REASONS = [
  'insufficient_guests',
  'weather',
  'vehicle',
  'supplier',
  'plans',
  'authority',
  'other',
] as const;

export const DEPARTURE_OBLIGATION_KINDS: readonly string[] = [
  'debt',
  'refund',
  'reconciliation',
];

export const DEPARTURE_COST_KINDS: readonly string[] = [
  'supplier',
  'advance',
  'reimbursement',
  'remittance',
];

export const RESTRICTED_DEPARTURE_TASK_KINDS: readonly string[] = [
  ...DEPARTURE_OBLIGATION_KINDS,
  ...DEPARTURE_COST_KINDS,
];

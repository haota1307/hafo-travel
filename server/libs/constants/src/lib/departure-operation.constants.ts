export const DEPARTURE_OPERATION_STATUSES = [
  'preparing',
  'gathering',
  'departed',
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
  ManualDepartureNoticeKind | 'automatic_reminder';

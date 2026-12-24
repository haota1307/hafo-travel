import type { MigrationInterface } from 'typeorm';

type BookingMigration = new () => MigrationInterface;

export const bookingCreateMigrations = [
  require('@booking/migrations/1796083200000-create-inquiries.cjs'),
  require('@booking/migrations/1796256000000-create-tours-and-departures.cjs'),
  require('@booking/migrations/1796256000002-soft-delete-tours.cjs'),
  require('@booking/migrations/1796256000003-soft-delete-departures.cjs'),
  require('@booking/migrations/1796256000004-add-departure-pricing-and-inquiry-selection.cjs'),
  require('@booking/migrations/1796256000005-add-tour-public-id.cjs'),
  require('@booking/migrations/1796256000006-create-idempotency.cjs'),
  require('@booking/migrations/1796256000007-create-bookings.cjs'),
  require('@booking/migrations/1796256000008-create-audit-outbox.cjs'),
  require('@booking/migrations/1796256000013-booking-collections.cjs'),
  require('@booking/migrations/1796256000015-booking-receipts.cjs'),
  require('@booking/migrations/1796256000037-void-receipts.cjs'),
  require('@booking/migrations/1796256000038-receipt-messages.cjs'),
  require('@booking/migrations/1796256000039-payment-revisions.cjs'),
  require('@booking/migrations/1796256000040-booking-email-outbox.cjs'),
  require('@booking/migrations/1796256000041-booking-customer-requests.cjs'),
  require('@booking/migrations/1796256000042-booking-departure-requests.cjs'),
  require('@booking/migrations/1796256000043-booking-payment-reminders.cjs'),
  require('@booking/migrations/1796256000044-booking-refunds.cjs'),
  require('@booking/migrations/1796256000045-customer-refund-history.cjs'),
  require('@booking/migrations/1796256000046-departure-operations.cjs'),
  require('@booking/migrations/1796256000047-booking-passenger-ids.cjs'),
  require('@booking/migrations/1796256000048-departure-operator.cjs'),
  require('@booking/migrations/1796256000049-departure-meeting.cjs'),
  require('@booking/migrations/1796256000050-departure-notifications.cjs'),
  require('@booking/migrations/1796256000051-departure-attendance.cjs'),
  require('@booking/migrations/1796256000052-departure-cancellation.cjs'),
  require('@booking/migrations/1796256000053-departure-cancellation-bookings.cjs'),
  require('@booking/migrations/1796256000054-departure-cancellation-notices.cjs'),
  require('@booking/migrations/1796256000055-cancellation-cases.cjs'),
  require('@booking/migrations/1796256000056-cancellation-refunds.cjs'),
  require('@booking/migrations/1796256000057-cancellation-reconciliation.cjs'),
  require('@booking/migrations/1796256000058-departure-completion.cjs'),
  require('@booking/migrations/1796256000059-departure-tasks.cjs'),
  require('@booking/migrations/1796256000060-departure-obligations.cjs'),
  require('@booking/migrations/1796256000061-internal-costs.cjs'),
  require('@booking/migrations/1796256000062-completion-notices.cjs'),
].flatMap((migration) => Object.values(migration)) as BookingMigration[];

export const bookingInquiryMigrations = [
  ...bookingCreateMigrations,
  ...Object.values(
    require('@booking/migrations/1796169600000-soft-delete-inquiries.cjs'),
  ),
] as BookingMigration[];

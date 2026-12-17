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
].flatMap((migration) => Object.values(migration)) as BookingMigration[];

export const bookingInquiryMigrations = [
  ...bookingCreateMigrations,
  ...Object.values(
    require('@booking/migrations/1796169600000-soft-delete-inquiries.cjs'),
  ),
] as BookingMigration[];

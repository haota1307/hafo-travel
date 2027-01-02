const {
  CustomerCart1796256000084,
} = require('../apps/booking/migrations/1796256000084-customer-cart.cjs');
const {
  CancellationNotifications1796256000069,
} = require('../apps/booking/migrations/1796256000069-cancellation-notifications.cjs');
const {
  TaskNotifications1796256000068,
} = require('../apps/booking/migrations/1796256000068-task-notifications.cjs');
const {
  MeetingNotifications1796256000067,
} = require('../apps/booking/migrations/1796256000067-meeting-notifications.cjs');
const { migratePostgres } = require('./postgres-db.cjs');

const {
  CreateInquiries1796083200000,
} = require('../apps/booking/migrations/1796083200000-create-inquiries.cjs');

const {
  SoftDeleteInquiries1796169600000,
} = require('../apps/booking/migrations/1796169600000-soft-delete-inquiries.cjs');
const {
  CreateToursAndDepartures1796256000000,
} = require('../apps/booking/migrations/1796256000000-create-tours-and-departures.cjs');
const {
  SeedPublicTours1796256000001,
} = require('../apps/booking/migrations/1796256000001-seed-public-tours.cjs');
const {
  SoftDeleteTours1796256000002,
} = require('../apps/booking/migrations/1796256000002-soft-delete-tours.cjs');
const {
  SoftDeleteDepartures1796256000003,
} = require('../apps/booking/migrations/1796256000003-soft-delete-departures.cjs');
const {
  AddDeparturePricingAndInquirySelection1796256000004,
} = require('../apps/booking/migrations/1796256000004-add-departure-pricing-and-inquiry-selection.cjs');
const {
  AddTourPublicId1796256000005,
} = require('../apps/booking/migrations/1796256000005-add-tour-public-id.cjs');
const {
  CreateIdempotency1796256000006,
} = require('../apps/booking/migrations/1796256000006-create-idempotency.cjs');
const {
  CreateBookings1796256000007,
} = require('../apps/booking/migrations/1796256000007-create-bookings.cjs');
const {
  CreateAuditOutbox1796256000008,
} = require('../apps/booking/migrations/1796256000008-create-audit-outbox.cjs');

const {
  BookingCollections1796256000013,
} = require('../apps/booking/migrations/1796256000013-booking-collections.cjs');
const {
  BookingReceipts1796256000015,
} = require('../apps/booking/migrations/1796256000015-booking-receipts.cjs');
const {
  VoidReceipts1796256000037,
} = require('../apps/booking/migrations/1796256000037-void-receipts.cjs');
const {
  ReceiptMessages1796256000038,
} = require('../apps/booking/migrations/1796256000038-receipt-messages.cjs');

const {
  PaymentRevisions1796256000039,
} = require('../apps/booking/migrations/1796256000039-payment-revisions.cjs');
const {
  BookingEmailOutbox1796256000040,
} = require('../apps/booking/migrations/1796256000040-booking-email-outbox.cjs');
const {
  BookingCustomerRequests1796256000041,
} = require('../apps/booking/migrations/1796256000041-booking-customer-requests.cjs');

const {
  BookingDepartureRequests1796256000042,
} = require('../apps/booking/migrations/1796256000042-booking-departure-requests.cjs');

const {
  BookingPaymentReminders1796256000043,
} = require('../apps/booking/migrations/1796256000043-booking-payment-reminders.cjs');
const {
  BookingRefunds1796256000044,
} = require('../apps/booking/migrations/1796256000044-booking-refunds.cjs');

const {
  CustomerRefundHistory1796256000045,
} = require('../apps/booking/migrations/1796256000045-customer-refund-history.cjs');
const {
  DepartureOperations1796256000046,
} = require('../apps/booking/migrations/1796256000046-departure-operations.cjs');
const {
  BookingPassengerIds1796256000047,
} = require('../apps/booking/migrations/1796256000047-booking-passenger-ids.cjs');
const {
  DepartureOperator1796256000048,
} = require('../apps/booking/migrations/1796256000048-departure-operator.cjs');
const {
  DepartureMeeting1796256000049,
} = require('../apps/booking/migrations/1796256000049-departure-meeting.cjs');
const {
  DepartureNotifications1796256000050,
} = require('../apps/booking/migrations/1796256000050-departure-notifications.cjs');
const {
  DepartureAttendance1796256000051,
} = require('../apps/booking/migrations/1796256000051-departure-attendance.cjs');
const {
  DepartureCancellation1796256000052,
} = require('../apps/booking/migrations/1796256000052-departure-cancellation.cjs');
const {
  DepartureCancellationBookings1796256000053,
} = require('../apps/booking/migrations/1796256000053-departure-cancellation-bookings.cjs');
const {
  DepartureCancellationNotices1796256000054,
} = require('../apps/booking/migrations/1796256000054-departure-cancellation-notices.cjs');
const {
  CancellationCases1796256000055,
} = require('../apps/booking/migrations/1796256000055-cancellation-cases.cjs');
const {
  CancellationRefunds1796256000056,
} = require('../apps/booking/migrations/1796256000056-cancellation-refunds.cjs');
const {
  CancellationReconciliation1796256000057,
} = require('../apps/booking/migrations/1796256000057-cancellation-reconciliation.cjs');
const {
  DepartureCompletion1796256000058,
} = require('../apps/booking/migrations/1796256000058-departure-completion.cjs');
const {
  DepartureTasks1796256000059,
} = require('../apps/booking/migrations/1796256000059-departure-tasks.cjs');

const {
  DepartureObligations1796256000060,
} = require('../apps/booking/migrations/1796256000060-departure-obligations.cjs');
const {
  InternalCosts1796256000061,
} = require('../apps/booking/migrations/1796256000061-internal-costs.cjs');
const {
  CompletionNotices1796256000062,
} = require('../apps/booking/migrations/1796256000062-completion-notices.cjs');

const {
  NotificationOutbox1796256000063,
} = require('../apps/booking/migrations/1796256000063-notification-outbox.cjs');
const {
  InquiryFollowUp1796256000064,
} = require('../apps/booking/migrations/1796256000064-inquiry-follow-up.cjs');
const {
  PaymentReminderNotifications1796256000065,
} = require('../apps/booking/migrations/1796256000065-payment-reminder-notifications.cjs');
const {
  RefundNotifications1796256000066,
} = require('../apps/booking/migrations/1796256000066-refund-notifications.cjs');
const {
  CreateDestinations1796256000070,
} = require('../apps/booking/migrations/1796256000070-create-destinations.cjs');
const {
  CreateTourReviews1796256000071,
} = require('../apps/booking/migrations/1796256000071-create-tour-reviews.cjs');
const {
  LinkTourDestinations1796256000072,
} = require('../apps/booking/migrations/1796256000072-link-tour-destinations.cjs');
const {
  DeleteTourReviews1796256000073,
} = require('../apps/booking/migrations/1796256000073-delete-tour-reviews.cjs');
const {
  TourReviewImages1796256000074,
} = require('../apps/booking/migrations/1796256000074-tour-review-images.cjs');
const {
  ReviewInvitations1796256000075,
} = require('../apps/booking/migrations/1796256000075-review-invitations.cjs');
const {
  TourReviewReplies1796256000076,
} = require('../apps/booking/migrations/1796256000076-tour-review-replies.cjs');
const {
  TourReviewModeration1796256000077,
} = require('../apps/booking/migrations/1796256000077-tour-review-moderation.cjs');
const {
  BookingSagas1796256000078,
} = require('../apps/booking/migrations/1796256000078-booking-sagas.cjs');
const {
  CreateAgePolicies1796256000079,
} = require('../apps/booking/migrations/1796256000079-create-age-policies.cjs');

const {
  CreateMeetingPoints1796256000080,
} = require('../apps/booking/migrations/1796256000080-create-meeting-points.cjs');

const {
  DefaultAgePolicy1796256000081,
} = require('../apps/booking/migrations/1796256000081-default-age-policy.cjs');

const {
  DepartureMeetingPoint1796256000082,
} = require('../apps/booking/migrations/1796256000082-departure-meeting-point.cjs');

const {
  TourAgePolicies1796256000083,
} = require('../apps/booking/migrations/1796256000083-tour-age-policies.cjs');

migratePostgres('Booking', [
  CreateInquiries1796083200000,
  SoftDeleteInquiries1796169600000,
  CreateToursAndDepartures1796256000000,
  SeedPublicTours1796256000001,
  SoftDeleteTours1796256000002,
  SoftDeleteDepartures1796256000003,
  AddDeparturePricingAndInquirySelection1796256000004,
  AddTourPublicId1796256000005,
  CreateIdempotency1796256000006,
  CreateBookings1796256000007,
  CreateAuditOutbox1796256000008,
  BookingCollections1796256000013,
  BookingReceipts1796256000015,
  VoidReceipts1796256000037,
  ReceiptMessages1796256000038,
  PaymentRevisions1796256000039,
  BookingEmailOutbox1796256000040,
  BookingCustomerRequests1796256000041,
  BookingDepartureRequests1796256000042,
  BookingPaymentReminders1796256000043,
  BookingRefunds1796256000044,
  CustomerRefundHistory1796256000045,
  DepartureOperations1796256000046,
  BookingPassengerIds1796256000047,
  DepartureOperator1796256000048,
  DepartureMeeting1796256000049,
  DepartureNotifications1796256000050,
  DepartureAttendance1796256000051,
  DepartureCancellation1796256000052,
  DepartureCancellationBookings1796256000053,
  DepartureCancellationNotices1796256000054,
  CancellationCases1796256000055,
  CancellationRefunds1796256000056,
  CancellationReconciliation1796256000057,
  DepartureCompletion1796256000058,
  DepartureTasks1796256000059,
  DepartureObligations1796256000060,
  InternalCosts1796256000061,
  CompletionNotices1796256000062,
  NotificationOutbox1796256000063,
  InquiryFollowUp1796256000064,
  PaymentReminderNotifications1796256000065,
  RefundNotifications1796256000066,
  MeetingNotifications1796256000067,
  TaskNotifications1796256000068,
  CancellationNotifications1796256000069,
  CreateDestinations1796256000070,
  CreateTourReviews1796256000071,
  LinkTourDestinations1796256000072,
  DeleteTourReviews1796256000073,
  TourReviewImages1796256000074,
  ReviewInvitations1796256000075,
  TourReviewReplies1796256000076,
  TourReviewModeration1796256000077,
  BookingSagas1796256000078,
  CreateAgePolicies1796256000079,
  CreateMeetingPoints1796256000080,
  DefaultAgePolicy1796256000081,
  DepartureMeetingPoint1796256000082,
  TourAgePolicies1796256000083,
  CustomerCart1796256000084,
  require('../apps/booking/migrations/1796256000086-payment-adjustments.cjs')
    .PaymentAdjustments1796256000086,
  require('../apps/booking/migrations/1796256000087-tour-knowledge.cjs')
    .TourKnowledge1796256000087,
]);

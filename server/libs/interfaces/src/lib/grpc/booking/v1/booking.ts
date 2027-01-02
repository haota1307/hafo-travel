import type { Metadata } from '@grpc/grpc-js';
import { Observable } from 'rxjs';

import { EmailLookup, PreparedEmail } from '../../notification/v1/notification';
import {
  CashReceipt,
  CreateRefundResponse,
  Payment,
  RefundInput,
} from '../../payment/v1/payment';

export const protobufPackage = 'booking.v1';

export const protobufFileName = 'booking/v1/booking.proto';

export interface MergeCartRequest {
  customerUserId: string;
  items: CartChoice[];
}

export interface MergeCartResult {
  results: CartConfirmation[];
}

export interface CartOwner {
  customerUserId: string;
}

export interface Cart {
  items: PublicDepartureQuote[];
}

export interface CartChoice {
  locale: string;
  slug: string;
  departureId: string;
  departureDate: string;
  adultCount: number;
  childCount: number;
  infantCount: number;
  priceVnd: number;
  childPriceVnd?: number | undefined;
  infantPriceVnd?: number | undefined;
  totalVnd: number;
}

export interface SaveCartItemRequest {
  customerUserId: string;
  item?: CartChoice | undefined;
}

export interface CartConfirmation {
  status: string;
  quote?: PublicDepartureQuote | undefined;
}

export interface RemoveCartItemRequest {
  customerUserId: string;
  departureId: string;
}

export interface AgePolicyId {
  id: string;
}

export interface AgePolicyActionRequest {
  id: string;
  actorUserId: string;
}

export type AgePolicyListQuery = Record<string, never>;

export interface AgePolicyList {
  items: AgePolicy[];
}

export interface AgePolicy {
  id: string;
  name: string;
  childMinAge: number;
  adultMinAge: number;
  active: boolean;
  isDefault: boolean;
  usageCount?: number | undefined;
}

export interface WriteAgePolicyRequest {
  name: string;
  childMinAge: number;
  adultMinAge: number;
  active: boolean;
  actorUserId: string;
  id?: string | undefined;
  confirmDuplicateAges: boolean;
}

export interface MeetingPointId {
  id: string;
}

export interface DeleteMeetingPointRequest {
  id: string;
  actorUserId: string;
}

export type MeetingPointListQuery = Record<string, never>;

export interface MeetingPointList {
  items: MeetingPoint[];
}

export interface MeetingPoint {
  id: string;
  nameVi: string;
  nameEn: string;
  address: string;
  mapsUrl: string;
  directionsVi: string;
  directionsEn: string;
  active: boolean;
  usageCount?: number | undefined;
}

export interface DepartureUsageList {
  total: number;
  items: DepartureUsage[];
}

export interface DepartureUsage {
  id: string;
  code: string;
  title: string;
  departureDate: string;
}

export interface WriteMeetingPointRequest {
  actorUserId: string;
  nameVi: string;
  nameEn: string;
  address: string;
  mapsUrl: string;
  directionsVi: string;
  directionsEn: string;
  active: boolean;
  id?: string | undefined;
}

export interface CatalogUsageQuery {
  id: string;
  locale: string;
  includeDetails: boolean;
}

export interface TourUsageList {
  total: number;
  items: TourUsage[];
}

export interface TourUsage {
  id: string;
  title: string;
  locale?: string | undefined;
}

export interface DestinationId {
  id: string;
}

export interface DeleteDestinationRequest {
  id: string;
  actorUserId: string;
}

export type DestinationListQuery = Record<string, never>;

export interface DestinationList {
  items: Destination[];
}

export interface Destination {
  id: string;
  nameVi: string;
  nameEn: string;
  description: string;
  active: boolean;
  image?: TourImage | undefined;
  usageCount?: number | undefined;
}

export interface WriteDestinationRequest {
  actorUserId: string;
  nameVi: string;
  nameEn: string;
  description: string;
  active: boolean;
  mediaId?: string | undefined;
  id?: string | undefined;
}

export interface CancellationCaseQuery {
  departureId?: string | undefined;
}

export interface CancellationCaseEvent {
  actorUserId: string;
  at: string;
  note?: string | undefined;
  appointment?: string | undefined;
  choice?: string | undefined;
  operatorName?: string | undefined;
}

export interface CancellationCase {
  departureId: string;
  bookingId: string;
  departureCode: string;
  bookingCode: string;
  name: string;
  status: string;
  retainedVnd?: number | undefined;
  operatorName?: string | undefined;
  dueAt?: string | undefined;
  overdue: boolean;
  escalation: boolean;
  directContact: boolean;
  history: CancellationCaseEvent[];
  bookingStatus: string;
  outcome?: string | undefined;
  reconciliationRequired: boolean;
  contactPhone?: string | undefined;
  contactEmail?: string | undefined;
  cancellationEmailFailed?: boolean | undefined;
}

export interface CancellationCases {
  items: CancellationCase[];
  completed: boolean;
  total: number;
  resolved: number;
  awaitingRefund: number;
  pending: number;
  overdue: number;
}

export interface AssignCancellationCasesRequest {
  cases: CancellationCaseKey[];
  actorUserId: string;
  operatorId?: string | undefined;
  operatorName?: string | undefined;
}

export interface CancellationCaseKey {
  departureId: string;
  bookingId: string;
}

export interface RecordCancellationContactRequest {
  departureId: string;
  bookingId: string;
  actorUserId: string;
  note: string;
  appointment?: string | undefined;
  choice?: string | undefined;
}

export type CancellationCaseResponse = Record<string, never>;

export interface PreviewDepartureNotificationsRequest {
  id: string;
  note?: string | undefined;
  kind?: string | undefined;
}

export interface DepartureNotificationPreviewItem {
  bookingId: string;
  bookingCode: string;
  contactName: string;
  contactPhone?: string | undefined;
  recipient?: string | undefined;
  state: string;
  subject: string;
  text: string;
  previewKey: string;
}

export interface DepartureNotificationPreview {
  items: DepartureNotificationPreviewItem[];
}

export interface DepartureNotificationSelection {
  bookingId: string;
  previewKey: string;
  subject?: string | undefined;
  text?: string | undefined;
}

export interface QueueDepartureNotificationsRequest {
  id: string;
  actorUserId: string;
  requestId: string;
  note?: string | undefined;
  selections: DepartureNotificationSelection[];
  kind?: string | undefined;
}

export interface QueueDepartureNotificationsResponse {
  queued: number;
}

export interface RetryDepartureNotificationRequest {
  id: string;
  actorUserId: string;
  requestId: string;
  notificationId: string;
  retryCancellations?: boolean | undefined;
}

export interface DepartureNotificationHistoryItem {
  id: string;
  bookingCode: string;
  kind: string;
  recipient: string;
  actorUserId?: string | undefined;
  requestedAt: string;
  completedAt?: string | undefined;
  status: string;
  canRetry: boolean;
}

export interface DepartureNotificationHistory {
  items: DepartureNotificationHistoryItem[];
}

export interface TourImage {
  asset?: string | undefined;
  mediaId?: string | undefined;
  url?: string | undefined;
  width?: number | undefined;
  height?: number | undefined;
}

export interface TourCardProperty {
  label: string;
  detail: string;
}

export interface TourInclusion {
  icon: string;
  label: string;
}

export interface TourInclusionColumn {
  items: TourInclusion[];
}

export interface TourTextColumn {
  items: string[];
}

export interface TourProgram {
  checkIn: string;
  checkOut: string;
  description: string[];
}

export interface TourScheduleItem {
  time: string;
  description: string;
}

export interface TourDay {
  title: string;
  description: string;
}

export interface TourFood {
  description: string[];
  meals: string[];
  diets: string[];
  images: TourImage[];
}

export interface TourTeamMember {
  name: string;
  role: string;
  bio: string[];
  image?: TourImage | undefined;
}

export interface TourMeeting {
  address: string[];
  description: string[];
  image?: TourImage | undefined;
}

export interface TourRichRun {
  text: string;
  bold: boolean;
  italic: boolean;
  href: string;
}

export interface TourRichLine {
  style: string;
  runs: TourRichRun[];
}

export interface TourBlock {
  id: string;
  kind: string;
  hidden: boolean;
  title: string;
  variant: string;
  text: TourRichLine[];
  images: TourImage[];
  caption: string;
  days: TourDay[];
}

export interface TourLayout {
  hero: string;
  relatedHidden: boolean;
  blocks: TourBlock[];
}

export interface TourPage {
  title: string;
  description: string;
  headline: string[];
  locationLabel: string;
  durationDays?: number | undefined;
  dates: string;
  guests: string;
  images: TourImage[];
  coverImage?: TourImage | undefined;
  cardTitle: string[];
  cardProperties: TourCardProperty[];
  about: string[];
  included: TourInclusionColumn[];
  special: string[];
  program?: TourProgram | undefined;
  schedule: TourScheduleItem[];
  scheduleDescription: string[];
  itinerary: TourDay[];
  food?: TourFood | undefined;
  team: TourTeamMember[];
  meeting?: TourMeeting | undefined;
  excluded: TourTextColumn[];
  relatedSlugs: string[];
  layout?: TourLayout | undefined;
  destinationIds: string[];
  durationNights?: number | undefined;
}

export interface TourLocaleState {
  locale: string;
  version: number;
  publishedAt?: string | undefined;
  hasUnpublishedChanges: boolean;
}

export interface TourSummary {
  id: string;
  slug: string;
  title: string;
  locationLabel: string;
  durationDays?: number | undefined;
  locales: TourLocaleState[];
  durationNights?: number | undefined;
}

export interface TourListQuery {
  locale: string;
  page?: number | undefined;
  limit?: number | undefined;
  search?: string | undefined;
  status?: string | undefined;
  sortBy?: string | undefined;
  sortOrder?: string | undefined;
}

export interface TourListResponse {
  items: TourSummary[];
  total: number;
  statusCounts: TourStatusCount[];
}

export interface TourStatusCount {
  status: string;
  count: number;
}

export interface BulkDeleteToursRequest {
  ids: string[];
  actorUserId: string;
}

export interface BulkDeleteToursResponse {
  deleted: number;
}

export interface TourLocaleRequest {
  id: string;
  locale: string;
}

export interface TourDetail {
  tour?: TourSummary | undefined;
  locale: string;
  version: number;
  page?: TourPage | undefined;
  departures: PublicTourDeparture[];
  fromPriceVnd?: number | undefined;
  guestAgeRules?: TourGuestAgeRules | undefined;
  publicPath?: string | undefined;
  agePolicySource?: TourAgePolicySource | undefined;
  currentAgePolicy?: AgePolicy | undefined;
}

export interface TourAgePolicySource {
  id: string;
  name: string;
  childMinAge: number;
  adultMinAge: number;
}

export interface TourGuestAgeRules {
  childMinAge: number;
  adultMinAge: number;
}

export interface UpdateTourGuestAgeRulesRequest {
  id: string;
  guestAgeRules?: TourGuestAgeRules | undefined;
  useDefaultAgePolicy: boolean;
  actorUserId: string;
  agePolicyId?: string | undefined;
  unlinkAgePolicy: boolean;
}

export interface TourGuestAgeRulesResponse {
  guestAgeRules?: TourGuestAgeRules | undefined;
  agePolicySource?: TourAgePolicySource | undefined;
}

export interface CreateTourRequest {
  title: string;
  locationLabel: string;
  durationDays: number;
  actorUserId?: string | undefined;
  idempotencyKey?: string | undefined;
  destinationIds: string[];
  agePolicyId?: string | undefined;
  guestAgeRules?: TourGuestAgeRules | undefined;
  durationNights?: number | undefined;
}

export interface WriteTourPageRequest {
  id: string;
  locale: string;
  version?: number | undefined;
  page?: TourPage | undefined;
  actorUserId: string;
}

export interface PublicTourListQuery {
  locale: string;
  page?: number | undefined;
  filters?: PublicTourFilters | undefined;
}

export interface PublicTourFilters {
  q?: string | undefined;
  destinationIds: string[];
  durationDays?: number | undefined;
  departureFrom?: string | undefined;
  departureTo?: string | undefined;
  minPrice?: number | undefined;
  maxPrice?: number | undefined;
  availableOnly?: boolean | undefined;
  sort?: string | undefined;
  featuredSlugs: string[];
  minRating?: number | undefined;
}

export interface PublicTourSearchQuery {
  locale: string;
  q?: string | undefined;
}

export interface PublicTourDestination {
  id: string;
  name: string;
}

export interface PublicTourSearchOptions {
  destinations: PublicTourDestination[];
  durations: number[];
  titles: string[];
  locations: string[];
}

export interface PublicTourReviewsQuery {
  slug: string;
  locale: string;
  rating?: number | undefined;
  sort: string;
  after?: string | undefined;
  hasImages?: boolean | undefined;
}

export interface ReviewImage {
  mediaId: string;
  url: string;
}

export interface PublicTourReview {
  id: string;
  customerUserId: string;
  rating: number;
  comment: string;
  createdAt: string;
  images: ReviewImage[];
  reply?: string | undefined;
}

export interface TourReviewSummary {
  average?: number | undefined;
  total: number;
  distribution: number[];
}

export interface PublicTourReviewsResponse {
  summary?: TourReviewSummary | undefined;
  items: PublicTourReview[];
  nextCursor?: string | undefined;
}

export interface TourProfilesRequest {
  locale: string;
  choices: TourReference[];
  party?: TourParty | undefined;
}

export interface TourParty {
  adultCount: number;
  childCount: number;
  infantCount: number;
}

export interface TourReference {
  slug: string;
  departureId?: string | undefined;
}

export interface TourProfiles {
  items: TourProfile[];
}

export interface TourProfile {
  slug: string;
  title: string;
  path: string;
  durationDays?: number | undefined;
  highlights: string[];
  averageRating?: number | undefined;
  reviewCount: number;
  departure?: PublicTourDeparture | undefined;
  totalVnd?: number | undefined;
  issue?: string | undefined;
}

export interface GroupTourQuery {
  locale: string;
  filters?: PublicTourFilters | undefined;
  adultCount: number;
  childCount: number;
  infantCount: number;
  maxTotal: number;
}

export interface GroupTourComparison {
  quotes: PublicDepartureQuote[];
}

export interface PublicDepartureQuoteRequest {
  locale: string;
  slug: string;
  departureId: string;
  adultCount: number;
  childCount: number;
  infantCount: number;
}

export interface PublicDepartureQuote {
  slug: string;
  title: string;
  publicPath: string;
  departureId: string;
  departureCode: string;
  departureDate: string;
  adultCount: number;
  childCount: number;
  infantCount: number;
  remainingSeats?: number | undefined;
  priceVnd?: number | undefined;
  childPriceVnd?: number | undefined;
  infantPriceVnd?: number | undefined;
  totalVnd?: number | undefined;
  issue?: string | undefined;
}

export interface PublicTourRequest {
  slug: string;
  locale: string;
  publicId?: number | undefined;
}

export interface PublicTourCard {
  slug: string;
  title: string[];
  properties: TourCardProperty[];
  image?: TourImage | undefined;
  fromPriceVnd?: number | undefined;
  publicPath?: string | undefined;
  locationLabel?: string | undefined;
  durationDays?: number | undefined;
  departureDate?: string | undefined;
  departureId?: string | undefined;
  averageRating?: number | undefined;
  reviewCount: number;
  durationNights?: number | undefined;
}

export interface PublicTourListResponse {
  items: PublicTourCard[];
  total: number;
}

export interface PublicTourDeparture {
  departureDate: string;
  priceVnd: number;
  id: string;
  code: string;
  childPriceVnd?: number | undefined;
  infantPriceVnd?: number | undefined;
  remainingSeats?: number | undefined;
}

export interface PublicTourDetail {
  slug: string;
  page?: TourPage | undefined;
  publishedLocales: string[];
  departures: PublicTourDeparture[];
  fromPriceVnd?: number | undefined;
  guestAgeRules?: TourGuestAgeRules | undefined;
  publicPath?: string | undefined;
  publicPaths: {
    [key: string]: string;
  };
}

export interface PublicTourDetail_PublicPathsEntry {
  key: string;
  value: string;
}

export interface DepartureListQuery {
  locale: string;
  page?: number | undefined;
  limit?: number | undefined;
  search?: string | undefined;
  status?: string | undefined;
  upcoming?: boolean | undefined;
  sortBy?: string | undefined;
  sortOrder?: string | undefined;
}

export interface BulkUpdateDepartureStatusRequest {
  ids: string[];
  status: string;
  actorUserId: string;
}

export interface BulkUpdateDepartureStatusResponse {
  updatedCount: number;
}

export interface BulkDeleteDeparturesRequest {
  ids: string[];
  actorUserId: string;
}

export interface BulkDeleteDeparturesResponse {
  deleted: number;
}

export interface DepartureListResponse {
  items: Departure[];
  total: number;
}

export interface DepartureTourOption {
  id: string;
  title: string;
}

export interface DepartureTourOptions {
  items: DepartureTourOption[];
}

export interface DepartureIdRequest {
  id: string;
  locale: string;
}

export interface WriteDepartureRequest {
  id?: string | undefined;
  tourId: string;
  departureDate: string;
  capacity: number;
  priceVnd: number;
  status: string;
  locale: string;
  childPriceVnd?: number | undefined;
  infantPriceVnd?: number | undefined;
  clearChildPriceVnd?: boolean | undefined;
  clearInfantPriceVnd?: boolean | undefined;
  actorUserId?: string | undefined;
  idempotencyKey?: string | undefined;
}

export interface Departure {
  id: string;
  code: string;
  tourId: string;
  tourTitle: string;
  departureDate: string;
  capacity: number;
  priceVnd: number;
  status: string;
  tourDeleted: boolean;
  childPriceVnd?: number | undefined;
  infantPriceVnd?: number | undefined;
  heldSeats: number;
  confirmedSeats: number;
  remainingSeats: number;
  operationStatus?: string | undefined;
}

export interface DepartureOperationListQuery {
  locale: string;
  page?: number | undefined;
  limit?: number | undefined;
  search?: string | undefined;
  tourId?: string | undefined;
  dateFrom?: string | undefined;
  dateTo?: string | undefined;
  operationStatus?: string | undefined;
  includePast?: boolean | undefined;
  operatorId?: string | undefined;
  missingPassengers?: boolean | undefined;
  missingMeeting?: boolean | undefined;
  excludeDeparted?: boolean | undefined;
  hasConfirmedBookings?: boolean | undefined;
  sortOrder?: string | undefined;
}

export type GetDepartureOperationOverviewRequest = Record<string, never>;

export interface DepartureOperationOverview {
  dateFrom: string;
  dateTo: string;
  missingMeetingDepartures: number;
  missingPassengers: number;
}

export interface DepartureOperation {
  id: string;
  code: string;
  tourId: string;
  tourTitle: string;
  departureDate: string;
  capacity: number;
  confirmedSeats: number;
  operationStatus: string;
  operationRevision: number;
  operatorId?: string | undefined;
  operatorName?: string | undefined;
  expectedReturnDate?: string | undefined;
  returnOverdue?: boolean | undefined;
  previouslyCompleted?: boolean | undefined;
  completePassengers: number;
  missingPassengers: number;
  meeting?: DepartureMeeting | undefined;
  meetingRevision: number;
  canStartGathering: boolean;
  canCancel?: boolean | undefined;
  presentPassengers?: number | undefined;
  absentPassengers?: number | undefined;
  unmarkedPassengers?: number | undefined;
  meetingScheduleChanged?: boolean | undefined;
  meetingPointSource?: MeetingPoint | undefined;
  meetingPointCurrent?: MeetingPoint | undefined;
}

export interface DepartureOperationActorRequest {
  id: string;
  actorUserId: string;
}

export type StartDepartureGatheringResponse = Record<string, never>;

export interface UpdateDepartureAttendanceRequest {
  id: string;
  bookingId: string;
  rowKey?: string | undefined;
  status: string;
  actorUserId: string;
}

export type UpdateDepartureAttendanceResponse = Record<string, never>;

export interface DepartureMeeting {
  date: string;
  time: string;
  locationName: string;
  address: string;
  mapsUrl?: string | undefined;
  contactPhone?: string | undefined;
  notes?: string | undefined;
  locationNameEn?: string | undefined;
  directionsVi?: string | undefined;
  directionsEn?: string | undefined;
}

export interface UpdateDepartureMeetingRequest {
  id: string;
  locale: string;
  actorUserId: string;
  meeting?: DepartureMeeting | undefined;
  meetingPointId?: string | undefined;
  reapplyMeetingPoint?: boolean | undefined;
}

export interface DepartureManifestRow {
  key: string;
  ageGroup: string;
  passengerId?: string | undefined;
  slotKey?: string | undefined;
  name?: string | undefined;
  dateOfBirth?: string | undefined;
  gender?: string | undefined;
  phoneNumber?: string | undefined;
  note?: string | undefined;
  attendanceStatus: string;
}

export interface DepartureManifestPendingRequest {
  id: string;
  type: string;
}

export interface DepartureManifestGroup {
  bookingId: string;
  bookingCode: string;
  contactName: string;
  contactPhone?: string | undefined;
  contactEmail?: string | undefined;
  remainingVnd: number;
  pendingRequest?: DepartureManifestPendingRequest | undefined;
  rows: DepartureManifestRow[];
  guestAgeRules?: TourGuestAgeRules | undefined;
}

export interface DepartureManifestRequest {
  id: string;
  locale: string;
  includeOperation: boolean;
}

export interface DepartureManifestResponse {
  groups: DepartureManifestGroup[];
  operation?: DepartureOperation | undefined;
}

export interface UpdateDepartureOperatorRequest {
  id: string;
  actorUserId: string;
  operatorId?: string | undefined;
  operatorName?: string | undefined;
}

export type UpdateDepartureOperatorResponse = Record<string, never>;

export interface DepartureOperationListResponse {
  items: DepartureOperation[];
  total: number;
}

export interface DepartureOperationHistoryEntry {
  id: string;
  occurredAt: string;
  actorUserId?: string | undefined;
  action: string;
  detailsJson: string;
}

export interface DepartureOperationHistoryResponse {
  items: DepartureOperationHistoryEntry[];
}

export interface CreatePublicInquiryRequest {
  name: string;
  email?: string | undefined;
  phoneNumber?: string | undefined;
  message?: string | undefined;
  retreatSlug?: string | undefined;
  departureSelection?: InquiryDepartureSelectionInput | undefined;
  idempotencyKey?: string | undefined;
}

export interface CreatePublicInquiryResponse {
  id: string;
  replayed?: boolean | undefined;
  notSaved?: boolean | undefined;
}

export interface InquiryDepartureSelectionInput {
  departureId: string;
  departureDate: string;
  locale: string;
  adultCount?: number | undefined;
  childCount?: number | undefined;
  infantCount?: number | undefined;
}

export interface InquiryDepartureSelection {
  departureId: string;
  departureCode: string;
  departureDate: string;
  adultCount: number;
  childCount: number;
  infantCount: number;
}

export interface InquiryContact {
  name: string;
  email?: string | undefined;
  phoneNumber?: string | undefined;
  message?: string | undefined;
  retreatSlug?: string | undefined;
}

export interface InquiryProcessing {
  status?: string | undefined;
  ownerUserId?: string | undefined;
  followUp?: string | undefined;
  note?: string | undefined;
}

export interface DeleteInquiryRequest {
  id: string;
  actorUserId: string;
}

export interface BulkDeleteInquiriesRequest {
  ids: string[];
  actorUserId: string;
}

export interface BulkDeleteInquiriesResponse {
  deleted: number;
}

export interface InquiryId {
  id: string;
}

export interface Inquiry {
  id: string;
  name: string;
  email?: string | undefined;
  phoneNumber?: string | undefined;
  message?: string | undefined;
  retreatSlug?: string | undefined;
  status: string;
  ownerUserId?: string | undefined;
  ownerName?: string | undefined;
  followUp?: string | undefined;
  note?: string | undefined;
  createdAt: string;
  departureSelection?: InquiryDepartureSelection | undefined;
}

export interface CreateManagedInquiryRequest {
  contact?: InquiryContact | undefined;
  processing?: InquiryProcessing | undefined;
  idempotencyKey?: string | undefined;
  actorUserId?: string | undefined;
}

export interface ListInquiriesRequest {
  page?: number | undefined;
  limit?: number | undefined;
  search?: string | undefined;
  status: string[];
  owner: string[];
  queue?: string | undefined;
  sortBy?: string | undefined;
  sortOrder?: string | undefined;
}

export interface ListInquiriesResponse {
  items: Inquiry[];
  total: number;
  statusCounts: InquiryStatusCount[];
  ownerCounts: InquiryOwnerCount[];
}

export interface InquiryStatusCount {
  status: string;
  count: number;
}

export interface InquiryOwnerCount {
  userId: string;
  name: string;
  count: number;
}

export interface UpdateInquiryRequest {
  id: string;
  processing?: InquiryProcessing | undefined;
  actorUserId: string;
}

export interface BulkUpdateInquiriesRequest {
  ids: string[];
  status?: string | undefined;
  ownerUserId?: string | undefined;
  actorUserId: string;
}

export interface BulkUpdateInquiriesResponse {
  updated: number;
}

export type GetInquiryOverviewRequest = Record<string, never>;

export interface InquiryOverview {
  newCount: number;
  unassignedCount: number;
  followUpCount: number;
  recent: Inquiry[];
}

export interface TourRevenue {
  id: string;
  title: string;
  image: string;
  amount: number;
}

export interface TourRevenueRanking {
  tours: TourRevenue[];
}

export interface BookingOverviewQuery {
  locale: string;
  from: string;
  to: string;
}

export interface BookingOccupancyDeparture {
  id: string;
  departureDate: string;
  capacity: number;
  confirmedSeats: number;
}

export interface BookingOccupancy {
  departures: BookingOccupancyDeparture[];
}

export interface BookingOverviewOrder {
  id: string;
  tourId: string;
  departureId: string;
  createdAt: string;
  status: string;
  guestCount: number;
}

export interface BookingOverviewTour {
  id: string;
  title: string;
  image: string;
}

export interface BookingOverview {
  orders: BookingOverviewOrder[];
  tours: BookingOverviewTour[];
}

export interface BookingLocaleRequest {
  locale: string;
  canConfirm?: boolean | undefined;
}

export interface TourReviewListQuery {
  locale: string;
  page?: number | undefined;
  limit?: number | undefined;
  search?: string | undefined;
  status?: string | undefined;
  tourId?: string | undefined;
  rating?: number | undefined;
  createdFrom?: string | undefined;
  createdTo?: string | undefined;
  sortBy?: string | undefined;
  sortOrder?: string | undefined;
}

export interface DashboardTourReview {
  id: string;
  customerUserId: string;
  rating: number;
  comment: string;
  createdAt: string;
  images: ReviewImage[];
  bookingId: string;
  bookingCode: string;
  tourId: string;
  tourTitle: string;
  status: string;
  reply?: string | undefined;
  moderationReason?: string | undefined;
}

export interface ModerateTourReviewRequest {
  id: string;
  action: string;
  reason: string;
}

export interface TourReviewModeration {
  action: string;
  reason: string;
}

export interface ReplyToTourReviewRequest {
  id: string;
  reply: string;
}

export interface TourReviewReply {
  reply: string;
}

export interface TourReviewListResponse {
  total: number;
  summary?: TourReviewSummary | undefined;
  items: DashboardTourReview[];
  tours: DepartureTourOption[];
}

export interface RetryPaymentAdjustmentRequest {
  id: string;
  step: string;
  actorUserId: string;
}

export interface OperationProgressRequest {
  scope: string;
  id: string;
  includeLink: boolean;
}

export interface OperationProgress {
  operation: string;
  status: string;
  runId?: string | undefined;
  reference?: string | undefined;
  adjustmentId?: string | undefined;
  step?: string | undefined;
}

export interface OperationProgressResponse {
  items: OperationProgress[];
}

export interface SagaListRequest {
  page: number;
  limit: number;
  search?: string | undefined;
  names: string[];
  statuses: string[];
  from?: string | undefined;
  to?: string | undefined;
}

export interface SagaListItem {
  id: string;
  name: string;
  references: string[];
  status: string;
  step: string;
  attempts: number;
  updatedAt: string;
}

export interface SagaStatistics {
  processing: number;
  waiting: number;
  intervention: number;
  completed: number;
}

export interface SagaListResponse {
  items: SagaListItem[];
  total: number;
  statistics?: SagaStatistics | undefined;
}

export interface SagaInterventionRequest {
  id: string;
  actorUserId: string;
  step: string;
  direction: string;
  revision: number;
  action: string;
  reason: string;
}

export interface SagaInterventionTarget {
  step: string;
  direction: string;
  action: string;
  outcome?: string | undefined;
}

export interface SagaDetailRequest {
  id: string;
  includeBooking: boolean;
}

export interface SagaStepEvent {
  at: string;
  attempt: number;
  direction: string;
  status: string;
  error?: string | undefined;
}

export interface SagaStepDetail {
  name: string;
  service: string;
  status: string;
  attempts: number;
  compensationStatus?: string | undefined;
  compensationAttempts?: number | undefined;
  history: SagaStepEvent[];
}

export interface SagaChild {
  id: string;
  references: string[];
  status: string;
  bookingId?: string | undefined;
}

export interface SagaInterventionDetail {
  at: string;
  actor: string;
  reason: string;
  step: string;
  direction: string;
  action: string;
  outcome?: string | undefined;
}

export interface SagaSignalDetail {
  receivedAt: string;
  step: string;
  status: string;
  reason: string;
}

export interface SagaDetail {
  id: string;
  name: string;
  references: string[];
  status: string;
  startedAt: string;
  updatedAt: string;
  revision: number;
  bookingId?: string | undefined;
  parentId?: string | undefined;
  steps: SagaStepDetail[];
  children: SagaChild[];
  interventions: SagaInterventionDetail[];
  signalTraces: SagaSignalDetail[];
  target?: SagaInterventionTarget | undefined;
}

export interface BookingListQuery {
  locale: string;
  page?: number | undefined;
  limit?: number | undefined;
  search?: string | undefined;
  status?: string | undefined;
  tourId?: string | undefined;
  departureId?: string | undefined;
  createdFrom?: string | undefined;
  createdTo?: string | undefined;
  departureFrom?: string | undefined;
  departureTo?: string | undefined;
  inquiryId?: string | undefined;
  sortBy?: string | undefined;
  sortOrder?: string | undefined;
  paymentStatus?: string | undefined;
  customerRequest?: string | undefined;
  refundStatus?: string | undefined;
}

export interface PaymentBookingsQuery {
  search?: string | undefined;
}

export interface CustomerBookingsQuery {
  locale: string;
  customerUserId: string;
}

export interface CustomerBookingCard {
  id: string;
  code: string;
  tourTitle: string;
  departureDate: string;
  guestCount: number;
  totalVnd: number;
  status: string;
  image?: TourImage | undefined;
  tripPhase?: string | undefined;
  departureId?: string | undefined;
  canReview: boolean;
}

export interface SubmitTourReviewRequest {
  id: string;
  locale: string;
  customerUserId: string;
  rating: number;
  comment?: string | undefined;
  mediaIds: string[];
}

export type DeleteTourReviewResponse = Record<string, never>;

export interface CustomerTourReview {
  id: string;
  rating: number;
  comment: string;
  status: string;
  createdAt: string;
  images: ReviewImage[];
  moderationReason?: string | undefined;
  suspended?: boolean | undefined;
}

export interface CustomerBookingsList {
  items: CustomerBookingCard[];
}

export interface CustomerBookingIdRequest {
  id: string;
  locale: string;
  customerUserId: string;
}

export interface CancelCustomerBookingRequest {
  id: string;
  locale: string;
  customerUserId: string;
  reason: string;
}

export type CancelCustomerBookingResponse = Record<string, never>;

export interface BookingCustomerRequest {
  id: string;
  type: string;
  status: string;
  reason: string;
  createdAt: string;
  expiresOn: string;
  resolvedAt?: string | undefined;
  resolutionReason?: string | undefined;
  proposedDepartureId?: string | undefined;
  proposedDepartureDate?: string | undefined;
  proposedTotalVnd?: number | undefined;
  priceDifferenceVnd?: number | undefined;
  preserved?: boolean | undefined;
}

export interface CustomerBookingDepartureChangeOption {
  departureId: string;
  departureDate: string;
  totalVnd: number;
  priceDifferenceVnd: number;
}

export interface CustomerBookingDepartureChangeOptions {
  items: CustomerBookingDepartureChangeOption[];
}

export interface RequestCustomerBookingDepartureChangeInput {
  id: string;
  locale: string;
  customerUserId: string;
  departureId: string;
  expectedTotalVnd?: number | undefined;
  expectedPriceDifferenceVnd?: number | undefined;
  expectedDepartureDate: string;
}

export interface RequestCustomerBookingCancellationRequest {
  id: string;
  locale: string;
  customerUserId: string;
  reason: string;
}

export interface WithdrawCustomerBookingRequestInput {
  id: string;
  locale: string;
  customerUserId: string;
  requestId: string;
}

export interface ResolveBookingCancellationRequestInput {
  id: string;
  locale: string;
  actorUserId: string;
  requestId: string;
  decision: string;
  reason: string;
}

export interface CustomerBookingPassenger {
  name: string;
  ageGroup: string;
  dateOfBirth?: string | undefined;
  gender?: string | undefined;
  phoneNumber?: string | undefined;
  note?: string | undefined;
  id?: string | undefined;
}

export interface UpdateCustomerBookingContactRequest {
  id: string;
  locale: string;
  customerUserId: string;
  name: string;
  email?: string | undefined;
  phoneNumber?: string | undefined;
}

export interface UpdateCustomerBookingPassengersRequest {
  id: string;
  locale: string;
  customerUserId: string;
  passengers: CustomerBookingPassenger[];
}

export interface CustomerBookingPayment {
  paymentType: string;
  amountVnd: number;
}

export interface CustomerBookingHistory {
  action: string;
  createdAt: string;
}

export interface CustomerBookingRefund {
  code: string;
  amountVnd: number;
  occurredAt: string;
  method: string;
}

export interface CustomerBookingDetail {
  id: string;
  code: string;
  tourTitle: string;
  departureDate: string;
  endDate?: string | undefined;
  status: string;
  holdExpiresAt?: string | undefined;
  name: string;
  email?: string | undefined;
  phoneNumber?: string | undefined;
  adultCount: number;
  childCount: number;
  infantCount: number;
  adultPriceVnd: number;
  childPriceVnd?: number | undefined;
  infantPriceVnd?: number | undefined;
  discountVnd?: number | undefined;
  surchargeVnd?: number | undefined;
  totalVnd: number;
  paidVnd: number;
  remainingVnd: number;
  paymentStatus: string;
  passengers: CustomerBookingPassenger[];
  itinerary: TourDay[];
  meetingPoint?: string | undefined;
  payments: CustomerBookingPayment[];
  history: CustomerBookingHistory[];
  canEditDetails: boolean;
  customerRequest?: BookingCustomerRequest | undefined;
  canRequestDepartureChange?: boolean | undefined;
  canRequestCancellation?: boolean | undefined;
  transferNeedsReview?: boolean | undefined;
  refundedVnd: number;
  refundStatus: string;
  refunds: CustomerBookingRefund[];
  meeting?: DepartureMeeting | undefined;
  canEditPassengers: boolean;
  departureCancellation?: string | undefined;
  rebookRequired?: boolean | undefined;
  tripPhase?: string | undefined;
  departureId?: string | undefined;
  canReview: boolean;
  review?: CustomerTourReview | undefined;
}

export interface PaymentBookingOption {
  id: string;
  code: string;
  name: string;
}

export interface PaymentBookingOptions {
  items: PaymentBookingOption[];
}

export interface BookingBalanceRequest {
  id: string;
}

export interface BookingBalance {
  id: string;
  code: string;
  name: string;
  status: string;
  holdExpiresAt: string;
  totalVnd: number;
  paidVnd: number;
  pendingVnd: number;
  remainingVnd: number;
  updatingFare?: boolean | undefined;
  depositPaid: boolean;
  createdAt: string;
}

export interface ReissueBookingPaymentRequest {
  paymentId: string;
  actorUserId: string;
  idempotencyKey: string;
  expiresInMinutes?: number | undefined;
}

export interface CreateBookingPaymentRequest {
  bookingId: string;
  actorUserId: string;
  idempotencyKey: string;
  amount: number;
  expiresInMinutes?: number | undefined;
  paymentType?: string | undefined;
  cash?: CashReceipt | undefined;
}

export interface BookingIdRequest {
  id: string;
  locale: string;
}

export interface RefundBookingSummariesRequest {
  locale: string;
  bookingIds: string[];
}

export interface RefundBookingSummary {
  bookingId: string;
  customerName: string;
  tourTitle: string;
}

export interface RefundBookingSummaries {
  items: RefundBookingSummary[];
}

export interface RefundBookingSearch {
  search: string;
}

export interface RefundBookingIds {
  bookingIds: string[];
}

export interface BookingPassenger {
  name: string;
  ageGroup: string;
  dateOfBirth?: string | undefined;
  gender?: string | undefined;
  phoneNumber?: string | undefined;
  note?: string | undefined;
  id?: string | undefined;
  attendanceStatus?: string | undefined;
}

export interface UpdateBookingPassengersRequest {
  id: string;
  locale: string;
  actorUserId: string;
  passengers: BookingPassenger[];
  departureMutation?: DeparturePassengerMutation | undefined;
  removalConfirmation?: PresentPassengerRemovalConfirmation | undefined;
}

export interface PresentPassengerRemovalConfirmation {
  passengerIds: string[];
}

export interface DeparturePassengerMutation {
  departureId: string;
  action: string;
  passengerId?: string | undefined;
  passenger?: BookingPassenger | undefined;
}

export interface ConfirmBookingRequest {
  id: string;
  locale: string;
  actorUserId: string;
  note?: string | undefined;
}

export interface CancelBookingRequest {
  id: string;
  locale: string;
  actorUserId: string;
  reason: string;
  note?: string | undefined;
  expectedPaidVnd?: number | undefined;
}

export interface ExtendBookingHoldRequest {
  id: string;
  locale: string;
  actorUserId: string;
  holdExpiresAt: string;
}

export interface AdjustBookingPriceRequest {
  id: string;
  locale: string;
  actorUserId: string;
  discountVnd?: number | undefined;
  surchargeVnd?: number | undefined;
  discountReason?: string | undefined;
  surchargeReason?: string | undefined;
}

export interface BookingDuplicateRequest {
  departureId: string;
  email?: string | undefined;
  phoneNumber?: string | undefined;
}

export interface BookingDuplicate {
  id: string;
  code: string;
}

export interface BookingDuplicateList {
  items: BookingDuplicate[];
}

export interface UpdateBookingContactRequest {
  id: string;
  locale: string;
  actorUserId: string;
  name: string;
  email?: string | undefined;
  phoneNumber?: string | undefined;
  note: string;
}

export interface CreateBookingRequest {
  customerUserId?: string | undefined;
  discountVnd?: number | undefined;
  surchargeVnd?: number | undefined;
  discountReason?: string | undefined;
  surchargeReason?: string | undefined;
  passengers: BookingPassenger[];
  inquiryId?: string | undefined;
  name: string;
  email?: string | undefined;
  phoneNumber?: string | undefined;
  departureId: string;
  adultCount: number;
  childCount: number;
  infantCount: number;
  holdExpiresAt?: string | undefined;
  note?: string | undefined;
  actorUserId: string;
  idempotencyKey?: string | undefined;
  locale: string;
  canConfirm?: boolean | undefined;
}

export interface CreateCustomerBookingRequest {
  customerUserId: string;
  idempotencyKey: string;
  locale: string;
  departureId: string;
  adultCount: number;
  childCount: number;
  infantCount: number;
  name: string;
  email: string;
  phoneNumber: string;
  note?: string | undefined;
  expectedAdultPriceVnd: number;
  expectedChildPriceVnd?: number | undefined;
  expectedInfantPriceVnd?: number | undefined;
  allowAdditionalBooking?: boolean | undefined;
  paymentChoice?: string | undefined;
}

export interface CustomerBookingCreationSummary {
  id: string;
  code: string;
  status: string;
  totalVnd: number;
  holdExpiresAt: string;
}

export interface CustomerBookingQuote {
  adultPriceVnd: number;
  childPriceVnd?: number | undefined;
  infantPriceVnd?: number | undefined;
  remainingSeats: number;
  totalVnd?: number | undefined;
}

export interface CustomerBookingCreation {
  outcome: string;
  booking?: CustomerBookingCreationSummary | undefined;
  quote?: CustomerBookingQuote | undefined;
}

export interface CreateCustomerBookingPaymentRequest {
  bookingId: string;
  customerUserId: string;
  locale: string;
  choice: string;
  idempotencyKey: string;
}

export interface GetCustomerBookingPaymentRequest {
  bookingId: string;
  customerUserId: string;
  locale: string;
  paymentId: string;
}

export interface UpdateCustomerBookingPaymentRequest {
  bookingId: string;
  customerUserId: string;
  locale: string;
  paymentId: string;
  idempotencyKey: string;
  action: string;
}

export interface CustomerBookingPaymentSummary {
  id: string;
  code: string;
  status: string;
  tourTitle: string;
  departureDate: string;
  totalVnd: number;
  remainingVnd: number;
  holdExpiresAt: string;
}

export interface CustomerBankTransfer {
  bankCode: string;
  accountNumber: string;
  accountName: string;
  content: string;
}

export interface CustomerPaymentRequest {
  id: string;
  code: string;
  status: string;
  amountVnd: number;
  expiresAt: string;
  transfer?: CustomerBankTransfer | undefined;
}

export interface CustomerBookingPaymentResponse {
  booking?: CustomerBookingPaymentSummary | undefined;
  payment?: CustomerPaymentRequest | undefined;
  qrImageUrl?: string | undefined;
  canCreate?: boolean | undefined;
  canReissue?: boolean | undefined;
  canSwitchToFull?: boolean | undefined;
  transferNeedsReview?: boolean | undefined;
  paymentNotice?: string | undefined;
  paymentCreating?: boolean | undefined;
}

export interface Booking {
  customerUserId?: string | undefined;
  discountVnd?: number | undefined;
  surchargeVnd?: number | undefined;
  discountReason?: string | undefined;
  surchargeReason?: string | undefined;
  passengers: BookingPassenger[];
  inquiryId?: string | undefined;
  id: string;
  code: string;
  name: string;
  email?: string | undefined;
  phoneNumber?: string | undefined;
  departureId: string;
  departureCode: string;
  tourId: string;
  tourTitle: string;
  departureDate: string;
  adultCount: number;
  childCount: number;
  infantCount: number;
  adultPriceVnd: number;
  childPriceVnd?: number | undefined;
  infantPriceVnd?: number | undefined;
  totalVnd: number;
  guestAgeRules?: TourGuestAgeRules | undefined;
  status: string;
  holdExpiresAt: string;
  note: string;
  createdAt: string;
  createdBy: string;
  confirmedBy?: string | undefined;
  confirmedAt?: string | undefined;
  confirmationNote?: string | undefined;
  cancellationReason?: string | undefined;
  cancellationNote?: string | undefined;
  cancelledBy?: string | undefined;
  cancelledAt?: string | undefined;
  paymentStatus: string;
  paidVnd: number;
  remainingVnd: number;
  customerRequest?: BookingCustomerRequest | undefined;
  refundedVnd?: number | undefined;
  retainedVnd?: number | undefined;
  refundableVnd?: number | undefined;
  refundStatus?: string | undefined;
  meeting?: DepartureMeeting | undefined;
  departureOperationStatus?: string | undefined;
  requestHistory?: BookingRequestHistory | undefined;
}

export interface BookingReminderCheck {
  bookingId: string;
  customerUserId: string;
  occurrenceId: string;
  type: string;
  deadline: string;
  meetingDate: string;
  meetingTime: string;
  locationName: string;
}

export interface BookingReminderEligibility {
  eligible: boolean;
}

export interface ReconciliationAssigneeRequest {
  transactionId: string;
}

export interface ReconciliationAssignee {
  userId?: string | undefined;
}

export interface BookingRequestHistory {
  items: BookingCustomerRequest[];
}

export interface BookingListResponse {
  items: Booking[];
  total: number;
  filterDepartures: BookingFilterDeparture[];
  pendingCustomerRequestCount?: number | undefined;
}

export interface BookingFilterDeparture {
  id: string;
  code: string;
  tourId: string;
  tourTitle: string;
}

export interface BookingDeparture {
  tourSlug: string;
  id: string;
  code: string;
  tourId: string;
  tourTitle: string;
  departureDate: string;
  capacity: number;
  priceVnd: number;
  childPriceVnd?: number | undefined;
  infantPriceVnd?: number | undefined;
  heldSeats: number;
  confirmedSeats: number;
  remainingSeats: number;
  guestAgeRules?: TourGuestAgeRules | undefined;
}

export interface BookingDepartureList {
  items: BookingDeparture[];
}

export interface BookingHistory {
  id: string;
  action: string;
  actorUserId: string;
  createdAt: string;
  beforeJson?: string | undefined;
  afterJson: string;
}

export interface BookingHistoryList {
  items: BookingHistory[];
}

export interface UpdateBookingCountsRequest {
  id: string;
  locale: string;
  actorUserId: string;
  adultCount: number;
  childCount: number;
  infantCount: number;
  reason?: string | undefined;
}

export interface ChangeBookingDepartureRequest {
  id: string;
  locale: string;
  actorUserId: string;
  departureId: string;
  reason?: string | undefined;
  expectedTotalVnd?: number | undefined;
  expectedDepartureDate?: string | undefined;
  supportDiscountVnd?: number | undefined;
  sourceDepartureId?: string | undefined;
}

export interface AddDepartureTaskRequest {
  id: string;
  actorUserId: string;
  task?: DepartureTaskInput | undefined;
}

export interface DepartureTaskScope {
  canReadPayments: boolean;
}

export interface DepartureTaskSummary {
  id: string;
  departureId: string;
  departureCode: string;
  kind: string;
  content: string;
  operatorId: string;
  operatorName: string;
  dueDate: string;
  status: string;
  overdue: boolean;
  dueToday: boolean;
}

export interface DepartureTaskProgress {
  departureId: string;
  open: number;
  overdue: number;
}

export interface DepartureTaskSummaries {
  items: DepartureTaskSummary[];
  progress: DepartureTaskProgress[];
}

export interface DepartureTaskInput {
  kind: string;
  content: string;
  operatorId: string;
  operatorName: string;
  dueDate: string;
  bookingId?: string | undefined;
  amountVnd?: number | undefined;
  proof?: string | undefined;
  transactionId?: string | undefined;
  party?: string | undefined;
}

export interface UpdateDepartureTaskRequest {
  id: string;
  taskId: string;
  actorUserId: string;
  revision: number;
  status: string;
  operatorId?: string | undefined;
  operatorName?: string | undefined;
  dueDate?: string | undefined;
  reason?: string | undefined;
  result?: string | undefined;
  proof?: string | undefined;
  canReadPayments: boolean;
  canConfirmCosts: boolean;
  amountVnd?: number | undefined;
  restrictToAssignee: boolean;
}

export interface DepartureTask {
  id: string;
  departureId: string;
  kind: string;
  content: string;
  operatorId: string;
  operatorName: string;
  dueDate: string;
  bookingId?: string | undefined;
  amountVnd?: number | undefined;
  revision: number;
  status: string;
  overdue: boolean;
  historyJson: string;
  result?: string | undefined;
  proofIds: string[];
  transactionId?: string | undefined;
  party?: string | undefined;
  holderId?: string | undefined;
}

export interface DepartureObligation {
  bookingId: string;
  bookingCode: string;
  kind: string;
  amountVnd: number;
  transactionId?: string | undefined;
  paymentId?: string | undefined;
}

export interface DepartureCashReceipt {
  transactionId: string;
  bookingId: string;
  bookingCode: string;
  holderId: string;
  amountVnd: number;
}

export interface DepartureTasks {
  items: DepartureTask[];
  obligations: DepartureObligation[];
  cashReceipts: DepartureCashReceipt[];
  completionRevision?: string | undefined;
  needsHandover: boolean;
}

export interface DepartureTaskProofRequest {
  id: string;
  proofId: string;
  canReadPayments: boolean;
  operatorId?: string | undefined;
}

export interface DepartureTaskProof {
  proof: string;
}

export interface CompleteDepartureRequest {
  id: string;
  actorUserId: string;
  returned: boolean;
  passengersAccountedFor: boolean;
  safetyControlled: boolean;
  emergenciesReceived: boolean;
  actualReturnAt: string;
  outcome: string;
  dateReason?: string | undefined;
  description?: string | undefined;
  exceptions?: string | undefined;
  notes?: string | undefined;
  tasks: DepartureTaskInput[];
  completionRevision: string;
  collectionsRecorded: boolean;
  cashReceipted: boolean;
  hasShortage: boolean;
  shortageExplanation?: string | undefined;
  shortageResolution?: string | undefined;
  shortageApproved: boolean;
}

export interface ConfirmDepartureRequest {
  id: string;
  manifestRevision: string;
  confirmedAbsentCount?: number | undefined;
  actorUserId: string;
}

export type ConfirmDepartureResponse = Record<string, never>;

export interface CancellationImpact {
  pending: number;
  confirmed: number;
  passengers: number;
  retainedVnd: number;
  impactRevision: string;
}

export interface CancelDepartureRequest {
  id: string;
  actorUserId: string;
  impactRevision: string;
  reason: string;
  explanation: string;
  internalNote?: string | undefined;
}

export type CancelDepartureResponse = Record<string, never>;

export interface ReopenDepartureRequest {
  completion?: boolean | undefined;
  id: string;
  actorUserId: string;
  reason: string;
}

export type ReopenDepartureResponse = Record<string, never>;

export interface DepartureReadinessRequest {
  id: string;
}

export interface DepartureReadinessBlocker {
  type: string;
  bookingId: string;
  bookingCode: string;
  sourceDepartureId: string;
  proposedDepartureId?: string | undefined;
  requestId?: string | undefined;
  holdExpiresAt?: string | undefined;
  expiresOn?: string | undefined;
}

export interface DepartureReadiness {
  departureId: string;
  ready: boolean;
  blockers: DepartureReadinessBlocker[];
  manifestRevision: string;
  unmarkedPassengers: number;
}

export const BOOKING_V1_PACKAGE_NAME = 'booking.v1';

export interface EmailSourceServiceClient {
  prepareEmail(
    request: EmailLookup,
    metadata?: Metadata,
  ): Observable<PreparedEmail>;
}

export interface EmailSourceServiceController {
  prepareEmail(
    request: EmailLookup,
    metadata?: Metadata,
  ): Promise<PreparedEmail> | Observable<PreparedEmail> | PreparedEmail;
}

export const EMAIL_SOURCE_SERVICE_NAME = 'EmailSourceService';

export interface CartServiceClient {
  mergeCart(
    request: MergeCartRequest,
    metadata?: Metadata,
  ): Observable<MergeCartResult>;
  getCart(request: CartOwner, metadata?: Metadata): Observable<Cart>;
  saveCartItem(
    request: SaveCartItemRequest,
    metadata?: Metadata,
  ): Observable<CartConfirmation>;
  removeCartItem(
    request: RemoveCartItemRequest,
    metadata?: Metadata,
  ): Observable<Cart>;
}

export interface CartServiceController {
  mergeCart(
    request: MergeCartRequest,
    metadata?: Metadata,
  ): Promise<MergeCartResult> | Observable<MergeCartResult> | MergeCartResult;
  getCart(
    request: CartOwner,
    metadata?: Metadata,
  ): Promise<Cart> | Observable<Cart> | Cart;
  saveCartItem(
    request: SaveCartItemRequest,
    metadata?: Metadata,
  ):
    Promise<CartConfirmation> | Observable<CartConfirmation> | CartConfirmation;
  removeCartItem(
    request: RemoveCartItemRequest,
    metadata?: Metadata,
  ): Promise<Cart> | Observable<Cart> | Cart;
}

export const CART_SERVICE_NAME = 'CartService';

export interface InquiryServiceClient {
  createPublicInquiry(
    request: CreatePublicInquiryRequest,
    metadata?: Metadata,
  ): Observable<CreatePublicInquiryResponse>;
  replayPublicInquiry(
    request: CreatePublicInquiryRequest,
    metadata?: Metadata,
  ): Observable<InquiryId>;
  createManagedInquiry(
    request: CreateManagedInquiryRequest,
    metadata?: Metadata,
  ): Observable<Inquiry>;
  listInquiries(
    request: ListInquiriesRequest,
    metadata?: Metadata,
  ): Observable<ListInquiriesResponse>;
  deleteInquiry(
    request: DeleteInquiryRequest,
    metadata?: Metadata,
  ): Observable<InquiryId>;
  bulkDeleteInquiries(
    request: BulkDeleteInquiriesRequest,
    metadata?: Metadata,
  ): Observable<BulkDeleteInquiriesResponse>;
  getInquiry(request: InquiryId, metadata?: Metadata): Observable<Inquiry>;
  updateInquiry(
    request: UpdateInquiryRequest,
    metadata?: Metadata,
  ): Observable<Inquiry>;
  bulkUpdateInquiries(
    request: BulkUpdateInquiriesRequest,
    metadata?: Metadata,
  ): Observable<BulkUpdateInquiriesResponse>;
  getInquiryOverview(
    request: GetInquiryOverviewRequest,
    metadata?: Metadata,
  ): Observable<InquiryOverview>;
}

export interface InquiryServiceController {
  createPublicInquiry(
    request: CreatePublicInquiryRequest,
    metadata?: Metadata,
  ):
    | Promise<CreatePublicInquiryResponse>
    | Observable<CreatePublicInquiryResponse>
    | CreatePublicInquiryResponse;
  replayPublicInquiry(
    request: CreatePublicInquiryRequest,
    metadata?: Metadata,
  ): Promise<InquiryId> | Observable<InquiryId> | InquiryId;
  createManagedInquiry(
    request: CreateManagedInquiryRequest,
    metadata?: Metadata,
  ): Promise<Inquiry> | Observable<Inquiry> | Inquiry;
  listInquiries(
    request: ListInquiriesRequest,
    metadata?: Metadata,
  ):
    | Promise<ListInquiriesResponse>
    | Observable<ListInquiriesResponse>
    | ListInquiriesResponse;
  deleteInquiry(
    request: DeleteInquiryRequest,
    metadata?: Metadata,
  ): Promise<InquiryId> | Observable<InquiryId> | InquiryId;
  bulkDeleteInquiries(
    request: BulkDeleteInquiriesRequest,
    metadata?: Metadata,
  ):
    | Promise<BulkDeleteInquiriesResponse>
    | Observable<BulkDeleteInquiriesResponse>
    | BulkDeleteInquiriesResponse;
  getInquiry(
    request: InquiryId,
    metadata?: Metadata,
  ): Promise<Inquiry> | Observable<Inquiry> | Inquiry;
  updateInquiry(
    request: UpdateInquiryRequest,
    metadata?: Metadata,
  ): Promise<Inquiry> | Observable<Inquiry> | Inquiry;
  bulkUpdateInquiries(
    request: BulkUpdateInquiriesRequest,
    metadata?: Metadata,
  ):
    | Promise<BulkUpdateInquiriesResponse>
    | Observable<BulkUpdateInquiriesResponse>
    | BulkUpdateInquiriesResponse;
  getInquiryOverview(
    request: GetInquiryOverviewRequest,
    metadata?: Metadata,
  ): Promise<InquiryOverview> | Observable<InquiryOverview> | InquiryOverview;
}

export const INQUIRY_SERVICE_NAME = 'InquiryService';

export interface AgePolicyServiceClient {
  listAgePolicies(
    request: AgePolicyListQuery,
    metadata?: Metadata,
  ): Observable<AgePolicyList>;
  getAgePolicyUsage(
    request: CatalogUsageQuery,
    metadata?: Metadata,
  ): Observable<TourUsageList>;
  saveAgePolicy(
    request: WriteAgePolicyRequest,
    metadata?: Metadata,
  ): Observable<AgePolicy>;
  setDefaultAgePolicy(
    request: AgePolicyActionRequest,
    metadata?: Metadata,
  ): Observable<AgePolicy>;
  deleteAgePolicy(
    request: AgePolicyActionRequest,
    metadata?: Metadata,
  ): Observable<AgePolicyId>;
}

export interface AgePolicyServiceController {
  listAgePolicies(
    request: AgePolicyListQuery,
    metadata?: Metadata,
  ): Promise<AgePolicyList> | Observable<AgePolicyList> | AgePolicyList;
  getAgePolicyUsage(
    request: CatalogUsageQuery,
    metadata?: Metadata,
  ): Promise<TourUsageList> | Observable<TourUsageList> | TourUsageList;
  saveAgePolicy(
    request: WriteAgePolicyRequest,
    metadata?: Metadata,
  ): Promise<AgePolicy> | Observable<AgePolicy> | AgePolicy;
  setDefaultAgePolicy(
    request: AgePolicyActionRequest,
    metadata?: Metadata,
  ): Promise<AgePolicy> | Observable<AgePolicy> | AgePolicy;
  deleteAgePolicy(
    request: AgePolicyActionRequest,
    metadata?: Metadata,
  ): Promise<AgePolicyId> | Observable<AgePolicyId> | AgePolicyId;
}

export const AGE_POLICY_SERVICE_NAME = 'AgePolicyService';

export interface DestinationServiceClient {
  listDestinations(
    request: DestinationListQuery,
    metadata?: Metadata,
  ): Observable<DestinationList>;
  getDestinationUsage(
    request: CatalogUsageQuery,
    metadata?: Metadata,
  ): Observable<TourUsageList>;
  saveDestination(
    request: WriteDestinationRequest,
    metadata?: Metadata,
  ): Observable<Destination>;
  deleteDestination(
    request: DeleteDestinationRequest,
    metadata?: Metadata,
  ): Observable<DestinationId>;
}

export interface DestinationServiceController {
  listDestinations(
    request: DestinationListQuery,
    metadata?: Metadata,
  ): Promise<DestinationList> | Observable<DestinationList> | DestinationList;
  getDestinationUsage(
    request: CatalogUsageQuery,
    metadata?: Metadata,
  ): Promise<TourUsageList> | Observable<TourUsageList> | TourUsageList;
  saveDestination(
    request: WriteDestinationRequest,
    metadata?: Metadata,
  ): Promise<Destination> | Observable<Destination> | Destination;
  deleteDestination(
    request: DeleteDestinationRequest,
    metadata?: Metadata,
  ): Promise<DestinationId> | Observable<DestinationId> | DestinationId;
}

export const DESTINATION_SERVICE_NAME = 'DestinationService';

export interface MeetingPointServiceClient {
  listMeetingPoints(
    request: MeetingPointListQuery,
    metadata?: Metadata,
  ): Observable<MeetingPointList>;
  getMeetingPointUsage(
    request: CatalogUsageQuery,
    metadata?: Metadata,
  ): Observable<DepartureUsageList>;
  saveMeetingPoint(
    request: WriteMeetingPointRequest,
    metadata?: Metadata,
  ): Observable<MeetingPoint>;
  deleteMeetingPoint(
    request: DeleteMeetingPointRequest,
    metadata?: Metadata,
  ): Observable<MeetingPointId>;
}

export interface MeetingPointServiceController {
  listMeetingPoints(
    request: MeetingPointListQuery,
    metadata?: Metadata,
  ):
    Promise<MeetingPointList> | Observable<MeetingPointList> | MeetingPointList;
  getMeetingPointUsage(
    request: CatalogUsageQuery,
    metadata?: Metadata,
  ):
    | Promise<DepartureUsageList>
    | Observable<DepartureUsageList>
    | DepartureUsageList;
  saveMeetingPoint(
    request: WriteMeetingPointRequest,
    metadata?: Metadata,
  ): Promise<MeetingPoint> | Observable<MeetingPoint> | MeetingPoint;
  deleteMeetingPoint(
    request: DeleteMeetingPointRequest,
    metadata?: Metadata,
  ): Promise<MeetingPointId> | Observable<MeetingPointId> | MeetingPointId;
}

export const MEETING_POINT_SERVICE_NAME = 'MeetingPointService';

export interface CatalogServiceClient {
  listTours(
    request: TourListQuery,
    metadata?: Metadata,
  ): Observable<TourListResponse>;
  getTour(
    request: TourLocaleRequest,
    metadata?: Metadata,
  ): Observable<TourDetail>;
  createTour(
    request: CreateTourRequest,
    metadata?: Metadata,
  ): Observable<TourDetail>;
  saveTourDraft(
    request: WriteTourPageRequest,
    metadata?: Metadata,
  ): Observable<TourDetail>;
  publishTour(
    request: WriteTourPageRequest,
    metadata?: Metadata,
  ): Observable<TourDetail>;
  updateTourGuestAgeRules(
    request: UpdateTourGuestAgeRulesRequest,
    metadata?: Metadata,
  ): Observable<TourGuestAgeRulesResponse>;
  bulkDeleteTours(
    request: BulkDeleteToursRequest,
    metadata?: Metadata,
  ): Observable<BulkDeleteToursResponse>;
  getTourProfiles(
    request: TourProfilesRequest,
    metadata?: Metadata,
  ): Observable<TourProfiles>;
  listPublicTours(
    request: PublicTourListQuery,
    metadata?: Metadata,
  ): Observable<PublicTourListResponse>;
  getPublicTourSearchOptions(
    request: PublicTourSearchQuery,
    metadata?: Metadata,
  ): Observable<PublicTourSearchOptions>;
  listPublicTourReviews(
    request: PublicTourReviewsQuery,
    metadata?: Metadata,
  ): Observable<PublicTourReviewsResponse>;
  quotePublicDeparture(
    request: PublicDepartureQuoteRequest,
    metadata?: Metadata,
  ): Observable<PublicDepartureQuote>;
  compareGroupTours(
    request: GroupTourQuery,
    metadata?: Metadata,
  ): Observable<GroupTourComparison>;
  getPublicTour(
    request: PublicTourRequest,
    metadata?: Metadata,
  ): Observable<PublicTourDetail>;
}

export interface CatalogServiceController {
  listTours(
    request: TourListQuery,
    metadata?: Metadata,
  ):
    Promise<TourListResponse> | Observable<TourListResponse> | TourListResponse;
  getTour(
    request: TourLocaleRequest,
    metadata?: Metadata,
  ): Promise<TourDetail> | Observable<TourDetail> | TourDetail;
  createTour(
    request: CreateTourRequest,
    metadata?: Metadata,
  ): Promise<TourDetail> | Observable<TourDetail> | TourDetail;
  saveTourDraft(
    request: WriteTourPageRequest,
    metadata?: Metadata,
  ): Promise<TourDetail> | Observable<TourDetail> | TourDetail;
  publishTour(
    request: WriteTourPageRequest,
    metadata?: Metadata,
  ): Promise<TourDetail> | Observable<TourDetail> | TourDetail;
  updateTourGuestAgeRules(
    request: UpdateTourGuestAgeRulesRequest,
    metadata?: Metadata,
  ):
    | Promise<TourGuestAgeRulesResponse>
    | Observable<TourGuestAgeRulesResponse>
    | TourGuestAgeRulesResponse;
  bulkDeleteTours(
    request: BulkDeleteToursRequest,
    metadata?: Metadata,
  ):
    | Promise<BulkDeleteToursResponse>
    | Observable<BulkDeleteToursResponse>
    | BulkDeleteToursResponse;
  getTourProfiles(
    request: TourProfilesRequest,
    metadata?: Metadata,
  ): Promise<TourProfiles> | Observable<TourProfiles> | TourProfiles;
  listPublicTours(
    request: PublicTourListQuery,
    metadata?: Metadata,
  ):
    | Promise<PublicTourListResponse>
    | Observable<PublicTourListResponse>
    | PublicTourListResponse;
  getPublicTourSearchOptions(
    request: PublicTourSearchQuery,
    metadata?: Metadata,
  ):
    | Promise<PublicTourSearchOptions>
    | Observable<PublicTourSearchOptions>
    | PublicTourSearchOptions;
  listPublicTourReviews(
    request: PublicTourReviewsQuery,
    metadata?: Metadata,
  ):
    | Promise<PublicTourReviewsResponse>
    | Observable<PublicTourReviewsResponse>
    | PublicTourReviewsResponse;
  quotePublicDeparture(
    request: PublicDepartureQuoteRequest,
    metadata?: Metadata,
  ):
    | Promise<PublicDepartureQuote>
    | Observable<PublicDepartureQuote>
    | PublicDepartureQuote;
  compareGroupTours(
    request: GroupTourQuery,
    metadata?: Metadata,
  ):
    | Promise<GroupTourComparison>
    | Observable<GroupTourComparison>
    | GroupTourComparison;
  getPublicTour(
    request: PublicTourRequest,
    metadata?: Metadata,
  ):
    Promise<PublicTourDetail> | Observable<PublicTourDetail> | PublicTourDetail;
}

export const CATALOG_SERVICE_NAME = 'CatalogService';

export interface DepartureReadinessServiceClient {
  getDepartureReadiness(
    request: DepartureReadinessRequest,
    metadata?: Metadata,
  ): Observable<DepartureReadiness>;
  addDepartureTask(
    request: AddDepartureTaskRequest,
    metadata?: Metadata,
  ): Observable<ConfirmDepartureResponse>;
  listDepartureTaskSummaries(
    request: DepartureTaskScope,
    metadata?: Metadata,
  ): Observable<DepartureTaskSummaries>;
  listDepartureTasks(
    request: DepartureReadinessRequest,
    metadata?: Metadata,
  ): Observable<DepartureTasks>;
  updateDepartureTask(
    request: UpdateDepartureTaskRequest,
    metadata?: Metadata,
  ): Observable<ConfirmDepartureResponse>;
  getDepartureTaskProof(
    request: DepartureTaskProofRequest,
    metadata?: Metadata,
  ): Observable<DepartureTaskProof>;
  completeDeparture(
    request: CompleteDepartureRequest,
    metadata?: Metadata,
  ): Observable<ConfirmDepartureResponse>;
  confirmDeparture(
    request: ConfirmDepartureRequest,
    metadata?: Metadata,
  ): Observable<ConfirmDepartureResponse>;
  previewCancellation(
    request: DepartureReadinessRequest,
    metadata?: Metadata,
  ): Observable<CancellationImpact>;
  cancelDeparture(
    request: CancelDepartureRequest,
    metadata?: Metadata,
  ): Observable<CancelDepartureResponse>;
  reopenDeparture(
    request: ReopenDepartureRequest,
    metadata?: Metadata,
  ): Observable<ReopenDepartureResponse>;
}

export interface DepartureReadinessServiceController {
  getDepartureReadiness(
    request: DepartureReadinessRequest,
    metadata?: Metadata,
  ):
    | Promise<DepartureReadiness>
    | Observable<DepartureReadiness>
    | DepartureReadiness;
  addDepartureTask(
    request: AddDepartureTaskRequest,
    metadata?: Metadata,
  ):
    | Promise<ConfirmDepartureResponse>
    | Observable<ConfirmDepartureResponse>
    | ConfirmDepartureResponse;
  listDepartureTaskSummaries(
    request: DepartureTaskScope,
    metadata?: Metadata,
  ):
    | Promise<DepartureTaskSummaries>
    | Observable<DepartureTaskSummaries>
    | DepartureTaskSummaries;
  listDepartureTasks(
    request: DepartureReadinessRequest,
    metadata?: Metadata,
  ): Promise<DepartureTasks> | Observable<DepartureTasks> | DepartureTasks;
  updateDepartureTask(
    request: UpdateDepartureTaskRequest,
    metadata?: Metadata,
  ):
    | Promise<ConfirmDepartureResponse>
    | Observable<ConfirmDepartureResponse>
    | ConfirmDepartureResponse;
  getDepartureTaskProof(
    request: DepartureTaskProofRequest,
    metadata?: Metadata,
  ):
    | Promise<DepartureTaskProof>
    | Observable<DepartureTaskProof>
    | DepartureTaskProof;
  completeDeparture(
    request: CompleteDepartureRequest,
    metadata?: Metadata,
  ):
    | Promise<ConfirmDepartureResponse>
    | Observable<ConfirmDepartureResponse>
    | ConfirmDepartureResponse;
  confirmDeparture(
    request: ConfirmDepartureRequest,
    metadata?: Metadata,
  ):
    | Promise<ConfirmDepartureResponse>
    | Observable<ConfirmDepartureResponse>
    | ConfirmDepartureResponse;
  previewCancellation(
    request: DepartureReadinessRequest,
    metadata?: Metadata,
  ):
    | Promise<CancellationImpact>
    | Observable<CancellationImpact>
    | CancellationImpact;
  cancelDeparture(
    request: CancelDepartureRequest,
    metadata?: Metadata,
  ):
    | Promise<CancelDepartureResponse>
    | Observable<CancelDepartureResponse>
    | CancelDepartureResponse;
  reopenDeparture(
    request: ReopenDepartureRequest,
    metadata?: Metadata,
  ):
    | Promise<ReopenDepartureResponse>
    | Observable<ReopenDepartureResponse>
    | ReopenDepartureResponse;
}

export const DEPARTURE_READINESS_SERVICE_NAME = 'DepartureReadinessService';

export interface DepartureOperationsServiceClient {
  listCancellationCases(
    request: CancellationCaseQuery,
    metadata?: Metadata,
  ): Observable<CancellationCases>;
  assignCancellationCases(
    request: AssignCancellationCasesRequest,
    metadata?: Metadata,
  ): Observable<CancellationCaseResponse>;
  recordCancellationContact(
    request: RecordCancellationContactRequest,
    metadata?: Metadata,
  ): Observable<CancellationCaseResponse>;
  listDepartureOperations(
    request: DepartureOperationListQuery,
    metadata?: Metadata,
  ): Observable<DepartureOperationListResponse>;
  getDepartureOperationOverview(
    request: GetDepartureOperationOverviewRequest,
    metadata?: Metadata,
  ): Observable<DepartureOperationOverview>;
  getDepartureOperation(
    request: DepartureIdRequest,
    metadata?: Metadata,
  ): Observable<DepartureOperation>;
  listDepartureOperationHistory(
    request: DepartureIdRequest,
    metadata?: Metadata,
  ): Observable<DepartureOperationHistoryResponse>;
  listDepartureOperationTours(
    request: PublicTourListQuery,
    metadata?: Metadata,
  ): Observable<DepartureTourOptions>;
  updateDepartureOperator(
    request: UpdateDepartureOperatorRequest,
    metadata?: Metadata,
  ): Observable<UpdateDepartureOperatorResponse>;
  getDepartureManifest(
    request: DepartureManifestRequest,
    metadata?: Metadata,
  ): Observable<DepartureManifestResponse>;
  updateDepartureMeeting(
    request: UpdateDepartureMeetingRequest,
    metadata?: Metadata,
  ): Observable<DepartureOperation>;
  updateDepartureAttendance(
    request: UpdateDepartureAttendanceRequest,
    metadata?: Metadata,
  ): Observable<UpdateDepartureAttendanceResponse>;
  startDepartureGathering(
    request: DepartureOperationActorRequest,
    metadata?: Metadata,
  ): Observable<StartDepartureGatheringResponse>;
}

export interface DepartureOperationsServiceController {
  listCancellationCases(
    request: CancellationCaseQuery,
    metadata?: Metadata,
  ):
    | Promise<CancellationCases>
    | Observable<CancellationCases>
    | CancellationCases;
  assignCancellationCases(
    request: AssignCancellationCasesRequest,
    metadata?: Metadata,
  ):
    | Promise<CancellationCaseResponse>
    | Observable<CancellationCaseResponse>
    | CancellationCaseResponse;
  recordCancellationContact(
    request: RecordCancellationContactRequest,
    metadata?: Metadata,
  ):
    | Promise<CancellationCaseResponse>
    | Observable<CancellationCaseResponse>
    | CancellationCaseResponse;
  listDepartureOperations(
    request: DepartureOperationListQuery,
    metadata?: Metadata,
  ):
    | Promise<DepartureOperationListResponse>
    | Observable<DepartureOperationListResponse>
    | DepartureOperationListResponse;
  getDepartureOperationOverview(
    request: GetDepartureOperationOverviewRequest,
    metadata?: Metadata,
  ):
    | Promise<DepartureOperationOverview>
    | Observable<DepartureOperationOverview>
    | DepartureOperationOverview;
  getDepartureOperation(
    request: DepartureIdRequest,
    metadata?: Metadata,
  ):
    | Promise<DepartureOperation>
    | Observable<DepartureOperation>
    | DepartureOperation;
  listDepartureOperationHistory(
    request: DepartureIdRequest,
    metadata?: Metadata,
  ):
    | Promise<DepartureOperationHistoryResponse>
    | Observable<DepartureOperationHistoryResponse>
    | DepartureOperationHistoryResponse;
  listDepartureOperationTours(
    request: PublicTourListQuery,
    metadata?: Metadata,
  ):
    | Promise<DepartureTourOptions>
    | Observable<DepartureTourOptions>
    | DepartureTourOptions;
  updateDepartureOperator(
    request: UpdateDepartureOperatorRequest,
    metadata?: Metadata,
  ):
    | Promise<UpdateDepartureOperatorResponse>
    | Observable<UpdateDepartureOperatorResponse>
    | UpdateDepartureOperatorResponse;
  getDepartureManifest(
    request: DepartureManifestRequest,
    metadata?: Metadata,
  ):
    | Promise<DepartureManifestResponse>
    | Observable<DepartureManifestResponse>
    | DepartureManifestResponse;
  updateDepartureMeeting(
    request: UpdateDepartureMeetingRequest,
    metadata?: Metadata,
  ):
    | Promise<DepartureOperation>
    | Observable<DepartureOperation>
    | DepartureOperation;
  updateDepartureAttendance(
    request: UpdateDepartureAttendanceRequest,
    metadata?: Metadata,
  ):
    | Promise<UpdateDepartureAttendanceResponse>
    | Observable<UpdateDepartureAttendanceResponse>
    | UpdateDepartureAttendanceResponse;
  startDepartureGathering(
    request: DepartureOperationActorRequest,
    metadata?: Metadata,
  ):
    | Promise<StartDepartureGatheringResponse>
    | Observable<StartDepartureGatheringResponse>
    | StartDepartureGatheringResponse;
}

export const DEPARTURE_OPERATIONS_SERVICE_NAME = 'DepartureOperationsService';

export interface DepartureNotificationsServiceClient {
  previewDepartureNotifications(
    request: PreviewDepartureNotificationsRequest,
    metadata?: Metadata,
  ): Observable<DepartureNotificationPreview>;
  queueDepartureNotifications(
    request: QueueDepartureNotificationsRequest,
    metadata?: Metadata,
  ): Observable<QueueDepartureNotificationsResponse>;
  listDepartureNotifications(
    request: DepartureIdRequest,
    metadata?: Metadata,
  ): Observable<DepartureNotificationHistory>;
  retryDepartureNotification(
    request: RetryDepartureNotificationRequest,
    metadata?: Metadata,
  ): Observable<QueueDepartureNotificationsResponse>;
}

export interface DepartureNotificationsServiceController {
  previewDepartureNotifications(
    request: PreviewDepartureNotificationsRequest,
    metadata?: Metadata,
  ):
    | Promise<DepartureNotificationPreview>
    | Observable<DepartureNotificationPreview>
    | DepartureNotificationPreview;
  queueDepartureNotifications(
    request: QueueDepartureNotificationsRequest,
    metadata?: Metadata,
  ):
    | Promise<QueueDepartureNotificationsResponse>
    | Observable<QueueDepartureNotificationsResponse>
    | QueueDepartureNotificationsResponse;
  listDepartureNotifications(
    request: DepartureIdRequest,
    metadata?: Metadata,
  ):
    | Promise<DepartureNotificationHistory>
    | Observable<DepartureNotificationHistory>
    | DepartureNotificationHistory;
  retryDepartureNotification(
    request: RetryDepartureNotificationRequest,
    metadata?: Metadata,
  ):
    | Promise<QueueDepartureNotificationsResponse>
    | Observable<QueueDepartureNotificationsResponse>
    | QueueDepartureNotificationsResponse;
}

export const DEPARTURE_NOTIFICATIONS_SERVICE_NAME =
  'DepartureNotificationsService';

export interface DepartureServiceClient {
  listDepartures(
    request: DepartureListQuery,
    metadata?: Metadata,
  ): Observable<DepartureListResponse>;
  listDepartureTours(
    request: PublicTourListQuery,
    metadata?: Metadata,
  ): Observable<DepartureTourOptions>;
  getDeparture(
    request: DepartureIdRequest,
    metadata?: Metadata,
  ): Observable<Departure>;
  createDeparture(
    request: WriteDepartureRequest,
    metadata?: Metadata,
  ): Observable<Departure>;
  updateDeparture(
    request: WriteDepartureRequest,
    metadata?: Metadata,
  ): Observable<Departure>;
  bulkUpdateDepartureStatus(
    request: BulkUpdateDepartureStatusRequest,
    metadata?: Metadata,
  ): Observable<BulkUpdateDepartureStatusResponse>;
  bulkDeleteDepartures(
    request: BulkDeleteDeparturesRequest,
    metadata?: Metadata,
  ): Observable<BulkDeleteDeparturesResponse>;
}

export interface DepartureServiceController {
  listDepartures(
    request: DepartureListQuery,
    metadata?: Metadata,
  ):
    | Promise<DepartureListResponse>
    | Observable<DepartureListResponse>
    | DepartureListResponse;
  listDepartureTours(
    request: PublicTourListQuery,
    metadata?: Metadata,
  ):
    | Promise<DepartureTourOptions>
    | Observable<DepartureTourOptions>
    | DepartureTourOptions;
  getDeparture(
    request: DepartureIdRequest,
    metadata?: Metadata,
  ): Promise<Departure> | Observable<Departure> | Departure;
  createDeparture(
    request: WriteDepartureRequest,
    metadata?: Metadata,
  ): Promise<Departure> | Observable<Departure> | Departure;
  updateDeparture(
    request: WriteDepartureRequest,
    metadata?: Metadata,
  ): Promise<Departure> | Observable<Departure> | Departure;
  bulkUpdateDepartureStatus(
    request: BulkUpdateDepartureStatusRequest,
    metadata?: Metadata,
  ):
    | Promise<BulkUpdateDepartureStatusResponse>
    | Observable<BulkUpdateDepartureStatusResponse>
    | BulkUpdateDepartureStatusResponse;
  bulkDeleteDepartures(
    request: BulkDeleteDeparturesRequest,
    metadata?: Metadata,
  ):
    | Promise<BulkDeleteDeparturesResponse>
    | Observable<BulkDeleteDeparturesResponse>
    | BulkDeleteDeparturesResponse;
}

export const DEPARTURE_SERVICE_NAME = 'DepartureService';

export interface BookingServiceClient {
  listPaymentBookings(
    request: PaymentBookingsQuery,
    metadata?: Metadata,
  ): Observable<PaymentBookingOptions>;
  getBookingBalance(
    request: BookingBalanceRequest,
    metadata?: Metadata,
  ): Observable<BookingBalance>;
  createBookingPayment(
    request: CreateBookingPaymentRequest,
    metadata?: Metadata,
  ): Observable<Payment>;
  createBookingRefund(
    request: RefundInput,
    metadata?: Metadata,
  ): Observable<CreateRefundResponse>;
  getTourRevenue(
    request: BookingOverviewQuery,
    metadata?: Metadata,
  ): Observable<TourRevenueRanking>;
  reissueBookingPayment(
    request: ReissueBookingPaymentRequest,
    metadata?: Metadata,
  ): Observable<Payment>;
  listTourReviews(
    request: TourReviewListQuery,
    metadata?: Metadata,
  ): Observable<TourReviewListResponse>;
  replyToTourReview(
    request: ReplyToTourReviewRequest,
    metadata?: Metadata,
  ): Observable<TourReviewReply>;
  moderateTourReview(
    request: ModerateTourReviewRequest,
    metadata?: Metadata,
  ): Observable<TourReviewModeration>;
  retryPaymentAdjustment(
    request: RetryPaymentAdjustmentRequest,
    metadata?: Metadata,
  ): Observable<OperationProgress>;
  getOperationProgress(
    request: OperationProgressRequest,
    metadata?: Metadata,
  ): Observable<OperationProgressResponse>;
  listSagas(
    request: SagaListRequest,
    metadata?: Metadata,
  ): Observable<SagaListResponse>;
  getSaga(
    request: SagaDetailRequest,
    metadata?: Metadata,
  ): Observable<SagaDetail>;
  interveneSaga(
    request: SagaInterventionRequest,
    metadata?: Metadata,
  ): Observable<SagaInterventionDetail>;
  listBookings(
    request: BookingListQuery,
    metadata?: Metadata,
  ): Observable<BookingListResponse>;
  listCustomerBookings(
    request: CustomerBookingsQuery,
    metadata?: Metadata,
  ): Observable<CustomerBookingsList>;
  getCustomerBooking(
    request: CustomerBookingIdRequest,
    metadata?: Metadata,
  ): Observable<CustomerBookingDetail>;
  submitTourReview(
    request: SubmitTourReviewRequest,
    metadata?: Metadata,
  ): Observable<CustomerTourReview>;
  updateTourReview(
    request: SubmitTourReviewRequest,
    metadata?: Metadata,
  ): Observable<CustomerTourReview>;
  deleteTourReview(
    request: CustomerBookingIdRequest,
    metadata?: Metadata,
  ): Observable<DeleteTourReviewResponse>;
  updateCustomerBookingContact(
    request: UpdateCustomerBookingContactRequest,
    metadata?: Metadata,
  ): Observable<CustomerBookingDetail>;
  updateCustomerBookingPassengers(
    request: UpdateCustomerBookingPassengersRequest,
    metadata?: Metadata,
  ): Observable<CustomerBookingDetail>;
  getReconciliationAssignee(
    request: ReconciliationAssigneeRequest,
    metadata?: Metadata,
  ): Observable<ReconciliationAssignee>;
  checkBookingReminder(
    request: BookingReminderCheck,
    metadata?: Metadata,
  ): Observable<BookingReminderEligibility>;
  getBooking(
    request: BookingIdRequest,
    metadata?: Metadata,
  ): Observable<Booking>;
  listRefundBookingSummaries(
    request: RefundBookingSummariesRequest,
    metadata?: Metadata,
  ): Observable<RefundBookingSummaries>;
  searchRefundBookingIds(
    request: RefundBookingSearch,
    metadata?: Metadata,
  ): Observable<RefundBookingIds>;
  checkBookingDuplicates(
    request: BookingDuplicateRequest,
    metadata?: Metadata,
  ): Observable<BookingDuplicateList>;
  updateBookingContact(
    request: UpdateBookingContactRequest,
    metadata?: Metadata,
  ): Observable<Booking>;
  adjustBookingPrice(
    request: AdjustBookingPriceRequest,
    metadata?: Metadata,
  ): Observable<Booking>;
  updateBookingPassengers(
    request: UpdateBookingPassengersRequest,
    metadata?: Metadata,
  ): Observable<Booking>;
  getBookingCountOptions(
    request: BookingIdRequest,
    metadata?: Metadata,
  ): Observable<BookingDeparture>;
  changeBookingDeparture(
    request: ChangeBookingDepartureRequest,
    metadata?: Metadata,
  ): Observable<Booking>;
  getBookingChangeDepartureOptions(
    request: BookingIdRequest,
    metadata?: Metadata,
  ): Observable<BookingDepartureList>;
  updateBookingCounts(
    request: UpdateBookingCountsRequest,
    metadata?: Metadata,
  ): Observable<Booking>;
  confirmBooking(
    request: ConfirmBookingRequest,
    metadata?: Metadata,
  ): Observable<Booking>;
  cancelBooking(
    request: CancelBookingRequest,
    metadata?: Metadata,
  ): Observable<Booking>;
  cancelCustomerBooking(
    request: CancelCustomerBookingRequest,
    metadata?: Metadata,
  ): Observable<CancelCustomerBookingResponse>;
  requestCustomerBookingCancellation(
    request: RequestCustomerBookingCancellationRequest,
    metadata?: Metadata,
  ): Observable<CustomerBookingDetail>;
  withdrawCustomerBookingRequest(
    request: WithdrawCustomerBookingRequestInput,
    metadata?: Metadata,
  ): Observable<CustomerBookingDetail>;
  resolveBookingCancellationRequest(
    request: ResolveBookingCancellationRequestInput,
    metadata?: Metadata,
  ): Observable<Booking>;
  getCustomerBookingDepartureChangeOptions(
    request: CustomerBookingIdRequest,
    metadata?: Metadata,
  ): Observable<CustomerBookingDepartureChangeOptions>;
  requestCustomerBookingDepartureChange(
    request: RequestCustomerBookingDepartureChangeInput,
    metadata?: Metadata,
  ): Observable<CustomerBookingDetail>;
  resolveBookingDepartureChangeRequest(
    request: ResolveBookingCancellationRequestInput,
    metadata?: Metadata,
  ): Observable<Booking>;
  extendBookingHold(
    request: ExtendBookingHoldRequest,
    metadata?: Metadata,
  ): Observable<Booking>;
  createBooking(
    request: CreateBookingRequest,
    metadata?: Metadata,
  ): Observable<Booking>;
  createCustomerBooking(
    request: CreateCustomerBookingRequest,
    metadata?: Metadata,
  ): Observable<CustomerBookingCreation>;
  createCustomerBookingPayment(
    request: CreateCustomerBookingPaymentRequest,
    metadata?: Metadata,
  ): Observable<CustomerBookingPaymentResponse>;
  getCustomerBookingPayment(
    request: GetCustomerBookingPaymentRequest,
    metadata?: Metadata,
  ): Observable<CustomerBookingPaymentResponse>;
  getCurrentCustomerBookingPayment(
    request: CustomerBookingIdRequest,
    metadata?: Metadata,
  ): Observable<CustomerBookingPaymentResponse>;
  updateCustomerBookingPayment(
    request: UpdateCustomerBookingPaymentRequest,
    metadata?: Metadata,
  ): Observable<CustomerBookingPaymentResponse>;
  listBookingDepartures(
    request: BookingLocaleRequest,
    metadata?: Metadata,
  ): Observable<BookingDepartureList>;
  getBookingHistory(
    request: BookingIdRequest,
    metadata?: Metadata,
  ): Observable<BookingHistoryList>;
}

export interface BookingServiceController {
  listPaymentBookings(
    request: PaymentBookingsQuery,
    metadata?: Metadata,
  ):
    | Promise<PaymentBookingOptions>
    | Observable<PaymentBookingOptions>
    | PaymentBookingOptions;
  getBookingBalance(
    request: BookingBalanceRequest,
    metadata?: Metadata,
  ): Promise<BookingBalance> | Observable<BookingBalance> | BookingBalance;
  createBookingPayment(
    request: CreateBookingPaymentRequest,
    metadata?: Metadata,
  ): Promise<Payment> | Observable<Payment> | Payment;
  createBookingRefund(
    request: RefundInput,
    metadata?: Metadata,
  ):
    | Promise<CreateRefundResponse>
    | Observable<CreateRefundResponse>
    | CreateRefundResponse;
  getTourRevenue(
    request: BookingOverviewQuery,
    metadata?: Metadata,
  ):
    | Promise<TourRevenueRanking>
    | Observable<TourRevenueRanking>
    | TourRevenueRanking;
  reissueBookingPayment(
    request: ReissueBookingPaymentRequest,
    metadata?: Metadata,
  ): Promise<Payment> | Observable<Payment> | Payment;
  listTourReviews(
    request: TourReviewListQuery,
    metadata?: Metadata,
  ):
    | Promise<TourReviewListResponse>
    | Observable<TourReviewListResponse>
    | TourReviewListResponse;
  replyToTourReview(
    request: ReplyToTourReviewRequest,
    metadata?: Metadata,
  ): Promise<TourReviewReply> | Observable<TourReviewReply> | TourReviewReply;
  moderateTourReview(
    request: ModerateTourReviewRequest,
    metadata?: Metadata,
  ):
    | Promise<TourReviewModeration>
    | Observable<TourReviewModeration>
    | TourReviewModeration;
  retryPaymentAdjustment(
    request: RetryPaymentAdjustmentRequest,
    metadata?: Metadata,
  ):
    | Promise<OperationProgress>
    | Observable<OperationProgress>
    | OperationProgress;
  getOperationProgress(
    request: OperationProgressRequest,
    metadata?: Metadata,
  ):
    | Promise<OperationProgressResponse>
    | Observable<OperationProgressResponse>
    | OperationProgressResponse;
  listSagas(
    request: SagaListRequest,
    metadata?: Metadata,
  ):
    Promise<SagaListResponse> | Observable<SagaListResponse> | SagaListResponse;
  getSaga(
    request: SagaDetailRequest,
    metadata?: Metadata,
  ): Promise<SagaDetail> | Observable<SagaDetail> | SagaDetail;
  interveneSaga(
    request: SagaInterventionRequest,
    metadata?: Metadata,
  ):
    | Promise<SagaInterventionDetail>
    | Observable<SagaInterventionDetail>
    | SagaInterventionDetail;
  listBookings(
    request: BookingListQuery,
    metadata?: Metadata,
  ):
    | Promise<BookingListResponse>
    | Observable<BookingListResponse>
    | BookingListResponse;
  listCustomerBookings(
    request: CustomerBookingsQuery,
    metadata?: Metadata,
  ):
    | Promise<CustomerBookingsList>
    | Observable<CustomerBookingsList>
    | CustomerBookingsList;
  getCustomerBooking(
    request: CustomerBookingIdRequest,
    metadata?: Metadata,
  ):
    | Promise<CustomerBookingDetail>
    | Observable<CustomerBookingDetail>
    | CustomerBookingDetail;
  submitTourReview(
    request: SubmitTourReviewRequest,
    metadata?: Metadata,
  ):
    | Promise<CustomerTourReview>
    | Observable<CustomerTourReview>
    | CustomerTourReview;
  updateTourReview(
    request: SubmitTourReviewRequest,
    metadata?: Metadata,
  ):
    | Promise<CustomerTourReview>
    | Observable<CustomerTourReview>
    | CustomerTourReview;
  deleteTourReview(
    request: CustomerBookingIdRequest,
    metadata?: Metadata,
  ):
    | Promise<DeleteTourReviewResponse>
    | Observable<DeleteTourReviewResponse>
    | DeleteTourReviewResponse;
  updateCustomerBookingContact(
    request: UpdateCustomerBookingContactRequest,
    metadata?: Metadata,
  ):
    | Promise<CustomerBookingDetail>
    | Observable<CustomerBookingDetail>
    | CustomerBookingDetail;
  updateCustomerBookingPassengers(
    request: UpdateCustomerBookingPassengersRequest,
    metadata?: Metadata,
  ):
    | Promise<CustomerBookingDetail>
    | Observable<CustomerBookingDetail>
    | CustomerBookingDetail;
  getReconciliationAssignee(
    request: ReconciliationAssigneeRequest,
    metadata?: Metadata,
  ):
    | Promise<ReconciliationAssignee>
    | Observable<ReconciliationAssignee>
    | ReconciliationAssignee;
  checkBookingReminder(
    request: BookingReminderCheck,
    metadata?: Metadata,
  ):
    | Promise<BookingReminderEligibility>
    | Observable<BookingReminderEligibility>
    | BookingReminderEligibility;
  getBooking(
    request: BookingIdRequest,
    metadata?: Metadata,
  ): Promise<Booking> | Observable<Booking> | Booking;
  listRefundBookingSummaries(
    request: RefundBookingSummariesRequest,
    metadata?: Metadata,
  ):
    | Promise<RefundBookingSummaries>
    | Observable<RefundBookingSummaries>
    | RefundBookingSummaries;
  searchRefundBookingIds(
    request: RefundBookingSearch,
    metadata?: Metadata,
  ):
    Promise<RefundBookingIds> | Observable<RefundBookingIds> | RefundBookingIds;
  checkBookingDuplicates(
    request: BookingDuplicateRequest,
    metadata?: Metadata,
  ):
    | Promise<BookingDuplicateList>
    | Observable<BookingDuplicateList>
    | BookingDuplicateList;
  updateBookingContact(
    request: UpdateBookingContactRequest,
    metadata?: Metadata,
  ): Promise<Booking> | Observable<Booking> | Booking;
  adjustBookingPrice(
    request: AdjustBookingPriceRequest,
    metadata?: Metadata,
  ): Promise<Booking> | Observable<Booking> | Booking;
  updateBookingPassengers(
    request: UpdateBookingPassengersRequest,
    metadata?: Metadata,
  ): Promise<Booking> | Observable<Booking> | Booking;
  getBookingCountOptions(
    request: BookingIdRequest,
    metadata?: Metadata,
  ):
    Promise<BookingDeparture> | Observable<BookingDeparture> | BookingDeparture;
  changeBookingDeparture(
    request: ChangeBookingDepartureRequest,
    metadata?: Metadata,
  ): Promise<Booking> | Observable<Booking> | Booking;
  getBookingChangeDepartureOptions(
    request: BookingIdRequest,
    metadata?: Metadata,
  ):
    | Promise<BookingDepartureList>
    | Observable<BookingDepartureList>
    | BookingDepartureList;
  updateBookingCounts(
    request: UpdateBookingCountsRequest,
    metadata?: Metadata,
  ): Promise<Booking> | Observable<Booking> | Booking;
  confirmBooking(
    request: ConfirmBookingRequest,
    metadata?: Metadata,
  ): Promise<Booking> | Observable<Booking> | Booking;
  cancelBooking(
    request: CancelBookingRequest,
    metadata?: Metadata,
  ): Promise<Booking> | Observable<Booking> | Booking;
  cancelCustomerBooking(
    request: CancelCustomerBookingRequest,
    metadata?: Metadata,
  ):
    | Promise<CancelCustomerBookingResponse>
    | Observable<CancelCustomerBookingResponse>
    | CancelCustomerBookingResponse;
  requestCustomerBookingCancellation(
    request: RequestCustomerBookingCancellationRequest,
    metadata?: Metadata,
  ):
    | Promise<CustomerBookingDetail>
    | Observable<CustomerBookingDetail>
    | CustomerBookingDetail;
  withdrawCustomerBookingRequest(
    request: WithdrawCustomerBookingRequestInput,
    metadata?: Metadata,
  ):
    | Promise<CustomerBookingDetail>
    | Observable<CustomerBookingDetail>
    | CustomerBookingDetail;
  resolveBookingCancellationRequest(
    request: ResolveBookingCancellationRequestInput,
    metadata?: Metadata,
  ): Promise<Booking> | Observable<Booking> | Booking;
  getCustomerBookingDepartureChangeOptions(
    request: CustomerBookingIdRequest,
    metadata?: Metadata,
  ):
    | Promise<CustomerBookingDepartureChangeOptions>
    | Observable<CustomerBookingDepartureChangeOptions>
    | CustomerBookingDepartureChangeOptions;
  requestCustomerBookingDepartureChange(
    request: RequestCustomerBookingDepartureChangeInput,
    metadata?: Metadata,
  ):
    | Promise<CustomerBookingDetail>
    | Observable<CustomerBookingDetail>
    | CustomerBookingDetail;
  resolveBookingDepartureChangeRequest(
    request: ResolveBookingCancellationRequestInput,
    metadata?: Metadata,
  ): Promise<Booking> | Observable<Booking> | Booking;
  extendBookingHold(
    request: ExtendBookingHoldRequest,
    metadata?: Metadata,
  ): Promise<Booking> | Observable<Booking> | Booking;
  createBooking(
    request: CreateBookingRequest,
    metadata?: Metadata,
  ): Promise<Booking> | Observable<Booking> | Booking;
  createCustomerBooking(
    request: CreateCustomerBookingRequest,
    metadata?: Metadata,
  ):
    | Promise<CustomerBookingCreation>
    | Observable<CustomerBookingCreation>
    | CustomerBookingCreation;
  createCustomerBookingPayment(
    request: CreateCustomerBookingPaymentRequest,
    metadata?: Metadata,
  ):
    | Promise<CustomerBookingPaymentResponse>
    | Observable<CustomerBookingPaymentResponse>
    | CustomerBookingPaymentResponse;
  getCustomerBookingPayment(
    request: GetCustomerBookingPaymentRequest,
    metadata?: Metadata,
  ):
    | Promise<CustomerBookingPaymentResponse>
    | Observable<CustomerBookingPaymentResponse>
    | CustomerBookingPaymentResponse;
  getCurrentCustomerBookingPayment(
    request: CustomerBookingIdRequest,
    metadata?: Metadata,
  ):
    | Promise<CustomerBookingPaymentResponse>
    | Observable<CustomerBookingPaymentResponse>
    | CustomerBookingPaymentResponse;
  updateCustomerBookingPayment(
    request: UpdateCustomerBookingPaymentRequest,
    metadata?: Metadata,
  ):
    | Promise<CustomerBookingPaymentResponse>
    | Observable<CustomerBookingPaymentResponse>
    | CustomerBookingPaymentResponse;
  listBookingDepartures(
    request: BookingLocaleRequest,
    metadata?: Metadata,
  ):
    | Promise<BookingDepartureList>
    | Observable<BookingDepartureList>
    | BookingDepartureList;
  getBookingHistory(
    request: BookingIdRequest,
    metadata?: Metadata,
  ):
    | Promise<BookingHistoryList>
    | Observable<BookingHistoryList>
    | BookingHistoryList;
}

export const BOOKING_SERVICE_NAME = 'BookingService';

export interface BookingOverviewServiceClient {
  getBookingOverview(
    request: BookingOverviewQuery,
    metadata?: Metadata,
  ): Observable<BookingOverview>;
  getBookingOccupancy(
    request: BookingOverviewQuery,
    metadata?: Metadata,
  ): Observable<BookingOccupancy>;
}

export interface BookingOverviewServiceController {
  getBookingOverview(
    request: BookingOverviewQuery,
    metadata?: Metadata,
  ): Promise<BookingOverview> | Observable<BookingOverview> | BookingOverview;
  getBookingOccupancy(
    request: BookingOverviewQuery,
    metadata?: Metadata,
  ):
    Promise<BookingOccupancy> | Observable<BookingOccupancy> | BookingOccupancy;
}

export const BOOKING_OVERVIEW_SERVICE_NAME = 'BookingOverviewService';

export const EMAIL_SOURCE_SERVICE_METHODS = {
  PREPARE_EMAIL: 'PrepareEmail',
} as const;

export const CART_SERVICE_METHODS = {
  MERGE_CART: 'MergeCart',
  GET_CART: 'GetCart',
  SAVE_CART_ITEM: 'SaveCartItem',
  REMOVE_CART_ITEM: 'RemoveCartItem',
} as const;

export const INQUIRY_SERVICE_METHODS = {
  CREATE_PUBLIC_INQUIRY: 'CreatePublicInquiry',
  REPLAY_PUBLIC_INQUIRY: 'ReplayPublicInquiry',
  CREATE_MANAGED_INQUIRY: 'CreateManagedInquiry',
  LIST_INQUIRIES: 'ListInquiries',
  DELETE_INQUIRY: 'DeleteInquiry',
  BULK_DELETE_INQUIRIES: 'BulkDeleteInquiries',
  GET_INQUIRY: 'GetInquiry',
  UPDATE_INQUIRY: 'UpdateInquiry',
  BULK_UPDATE_INQUIRIES: 'BulkUpdateInquiries',
  GET_INQUIRY_OVERVIEW: 'GetInquiryOverview',
} as const;

export const AGE_POLICY_SERVICE_METHODS = {
  LIST_AGE_POLICIES: 'ListAgePolicies',
  GET_AGE_POLICY_USAGE: 'GetAgePolicyUsage',
  SAVE_AGE_POLICY: 'SaveAgePolicy',
  SET_DEFAULT_AGE_POLICY: 'SetDefaultAgePolicy',
  DELETE_AGE_POLICY: 'DeleteAgePolicy',
} as const;

export const DESTINATION_SERVICE_METHODS = {
  LIST_DESTINATIONS: 'ListDestinations',
  GET_DESTINATION_USAGE: 'GetDestinationUsage',
  SAVE_DESTINATION: 'SaveDestination',
  DELETE_DESTINATION: 'DeleteDestination',
} as const;

export const MEETING_POINT_SERVICE_METHODS = {
  LIST_MEETING_POINTS: 'ListMeetingPoints',
  GET_MEETING_POINT_USAGE: 'GetMeetingPointUsage',
  SAVE_MEETING_POINT: 'SaveMeetingPoint',
  DELETE_MEETING_POINT: 'DeleteMeetingPoint',
} as const;

export const CATALOG_SERVICE_METHODS = {
  LIST_TOURS: 'ListTours',
  GET_TOUR: 'GetTour',
  CREATE_TOUR: 'CreateTour',
  SAVE_TOUR_DRAFT: 'SaveTourDraft',
  PUBLISH_TOUR: 'PublishTour',
  UPDATE_TOUR_GUEST_AGE_RULES: 'UpdateTourGuestAgeRules',
  BULK_DELETE_TOURS: 'BulkDeleteTours',
  GET_TOUR_PROFILES: 'GetTourProfiles',
  LIST_PUBLIC_TOURS: 'ListPublicTours',
  GET_PUBLIC_TOUR_SEARCH_OPTIONS: 'GetPublicTourSearchOptions',
  LIST_PUBLIC_TOUR_REVIEWS: 'ListPublicTourReviews',
  QUOTE_PUBLIC_DEPARTURE: 'QuotePublicDeparture',
  COMPARE_GROUP_TOURS: 'CompareGroupTours',
  GET_PUBLIC_TOUR: 'GetPublicTour',
} as const;

export const DEPARTURE_READINESS_SERVICE_METHODS = {
  GET_DEPARTURE_READINESS: 'GetDepartureReadiness',
  ADD_DEPARTURE_TASK: 'AddDepartureTask',
  LIST_DEPARTURE_TASK_SUMMARIES: 'ListDepartureTaskSummaries',
  LIST_DEPARTURE_TASKS: 'ListDepartureTasks',
  UPDATE_DEPARTURE_TASK: 'UpdateDepartureTask',
  GET_DEPARTURE_TASK_PROOF: 'GetDepartureTaskProof',
  COMPLETE_DEPARTURE: 'CompleteDeparture',
  CONFIRM_DEPARTURE: 'ConfirmDeparture',
  PREVIEW_CANCELLATION: 'PreviewCancellation',
  CANCEL_DEPARTURE: 'CancelDeparture',
  REOPEN_DEPARTURE: 'ReopenDeparture',
} as const;

export const DEPARTURE_OPERATIONS_SERVICE_METHODS = {
  LIST_CANCELLATION_CASES: 'ListCancellationCases',
  ASSIGN_CANCELLATION_CASES: 'AssignCancellationCases',
  RECORD_CANCELLATION_CONTACT: 'RecordCancellationContact',
  LIST_DEPARTURE_OPERATIONS: 'ListDepartureOperations',
  GET_DEPARTURE_OPERATION_OVERVIEW: 'GetDepartureOperationOverview',
  GET_DEPARTURE_OPERATION: 'GetDepartureOperation',
  LIST_DEPARTURE_OPERATION_HISTORY: 'ListDepartureOperationHistory',
  LIST_DEPARTURE_OPERATION_TOURS: 'ListDepartureOperationTours',
  UPDATE_DEPARTURE_OPERATOR: 'UpdateDepartureOperator',
  GET_DEPARTURE_MANIFEST: 'GetDepartureManifest',
  UPDATE_DEPARTURE_MEETING: 'UpdateDepartureMeeting',
  UPDATE_DEPARTURE_ATTENDANCE: 'UpdateDepartureAttendance',
  START_DEPARTURE_GATHERING: 'StartDepartureGathering',
} as const;

export const DEPARTURE_NOTIFICATIONS_SERVICE_METHODS = {
  PREVIEW_DEPARTURE_NOTIFICATIONS: 'PreviewDepartureNotifications',
  QUEUE_DEPARTURE_NOTIFICATIONS: 'QueueDepartureNotifications',
  LIST_DEPARTURE_NOTIFICATIONS: 'ListDepartureNotifications',
  RETRY_DEPARTURE_NOTIFICATION: 'RetryDepartureNotification',
} as const;

export const DEPARTURE_SERVICE_METHODS = {
  LIST_DEPARTURES: 'ListDepartures',
  LIST_DEPARTURE_TOURS: 'ListDepartureTours',
  GET_DEPARTURE: 'GetDeparture',
  CREATE_DEPARTURE: 'CreateDeparture',
  UPDATE_DEPARTURE: 'UpdateDeparture',
  BULK_UPDATE_DEPARTURE_STATUS: 'BulkUpdateDepartureStatus',
  BULK_DELETE_DEPARTURES: 'BulkDeleteDepartures',
} as const;

export const BOOKING_SERVICE_METHODS = {
  LIST_PAYMENT_BOOKINGS: 'ListPaymentBookings',
  GET_BOOKING_BALANCE: 'GetBookingBalance',
  CREATE_BOOKING_PAYMENT: 'CreateBookingPayment',
  CREATE_BOOKING_REFUND: 'CreateBookingRefund',
  GET_TOUR_REVENUE: 'GetTourRevenue',
  REISSUE_BOOKING_PAYMENT: 'ReissueBookingPayment',
  LIST_TOUR_REVIEWS: 'ListTourReviews',
  REPLY_TO_TOUR_REVIEW: 'ReplyToTourReview',
  MODERATE_TOUR_REVIEW: 'ModerateTourReview',
  RETRY_PAYMENT_ADJUSTMENT: 'RetryPaymentAdjustment',
  GET_OPERATION_PROGRESS: 'GetOperationProgress',
  LIST_SAGAS: 'ListSagas',
  GET_SAGA: 'GetSaga',
  INTERVENE_SAGA: 'InterveneSaga',
  LIST_BOOKINGS: 'ListBookings',
  LIST_CUSTOMER_BOOKINGS: 'ListCustomerBookings',
  GET_CUSTOMER_BOOKING: 'GetCustomerBooking',
  SUBMIT_TOUR_REVIEW: 'SubmitTourReview',
  UPDATE_TOUR_REVIEW: 'UpdateTourReview',
  DELETE_TOUR_REVIEW: 'DeleteTourReview',
  UPDATE_CUSTOMER_BOOKING_CONTACT: 'UpdateCustomerBookingContact',
  UPDATE_CUSTOMER_BOOKING_PASSENGERS: 'UpdateCustomerBookingPassengers',
  GET_RECONCILIATION_ASSIGNEE: 'GetReconciliationAssignee',
  CHECK_BOOKING_REMINDER: 'CheckBookingReminder',
  GET_BOOKING: 'GetBooking',
  LIST_REFUND_BOOKING_SUMMARIES: 'ListRefundBookingSummaries',
  SEARCH_REFUND_BOOKING_IDS: 'SearchRefundBookingIds',
  CHECK_BOOKING_DUPLICATES: 'CheckBookingDuplicates',
  UPDATE_BOOKING_CONTACT: 'UpdateBookingContact',
  ADJUST_BOOKING_PRICE: 'AdjustBookingPrice',
  UPDATE_BOOKING_PASSENGERS: 'UpdateBookingPassengers',
  GET_BOOKING_COUNT_OPTIONS: 'GetBookingCountOptions',
  CHANGE_BOOKING_DEPARTURE: 'ChangeBookingDeparture',
  GET_BOOKING_CHANGE_DEPARTURE_OPTIONS: 'GetBookingChangeDepartureOptions',
  UPDATE_BOOKING_COUNTS: 'UpdateBookingCounts',
  CONFIRM_BOOKING: 'ConfirmBooking',
  CANCEL_BOOKING: 'CancelBooking',
  CANCEL_CUSTOMER_BOOKING: 'CancelCustomerBooking',
  REQUEST_CUSTOMER_BOOKING_CANCELLATION: 'RequestCustomerBookingCancellation',
  WITHDRAW_CUSTOMER_BOOKING_REQUEST: 'WithdrawCustomerBookingRequest',
  RESOLVE_BOOKING_CANCELLATION_REQUEST: 'ResolveBookingCancellationRequest',
  GET_CUSTOMER_BOOKING_DEPARTURE_CHANGE_OPTIONS:
    'GetCustomerBookingDepartureChangeOptions',
  REQUEST_CUSTOMER_BOOKING_DEPARTURE_CHANGE:
    'RequestCustomerBookingDepartureChange',
  RESOLVE_BOOKING_DEPARTURE_CHANGE_REQUEST:
    'ResolveBookingDepartureChangeRequest',
  EXTEND_BOOKING_HOLD: 'ExtendBookingHold',
  CREATE_BOOKING: 'CreateBooking',
  CREATE_CUSTOMER_BOOKING: 'CreateCustomerBooking',
  CREATE_CUSTOMER_BOOKING_PAYMENT: 'CreateCustomerBookingPayment',
  GET_CUSTOMER_BOOKING_PAYMENT: 'GetCustomerBookingPayment',
  GET_CURRENT_CUSTOMER_BOOKING_PAYMENT: 'GetCurrentCustomerBookingPayment',
  UPDATE_CUSTOMER_BOOKING_PAYMENT: 'UpdateCustomerBookingPayment',
  LIST_BOOKING_DEPARTURES: 'ListBookingDepartures',
  GET_BOOKING_HISTORY: 'GetBookingHistory',
} as const;

export const BOOKING_OVERVIEW_SERVICE_METHODS = {
  GET_BOOKING_OVERVIEW: 'GetBookingOverview',
  GET_BOOKING_OCCUPANCY: 'GetBookingOccupancy',
} as const;

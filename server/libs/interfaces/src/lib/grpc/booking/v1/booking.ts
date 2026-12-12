import type { Metadata } from '@grpc/grpc-js';
import { Observable } from 'rxjs';

export const protobufPackage = 'booking.v1';

export const protobufFileName = 'booking/v1/booking.proto';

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
}

export interface TourGuestAgeRules {
  childMinAge: number;
  adultMinAge: number;
}

export interface UpdateTourGuestAgeRulesRequest {
  id: string;
  guestAgeRules?: TourGuestAgeRules | undefined;
  clearGuestAgeRules: boolean;
}

export interface TourGuestAgeRulesResponse {
  guestAgeRules?: TourGuestAgeRules | undefined;
}

export interface CreateTourRequest {
  title: string;
  locationLabel: string;
  durationDays: number;
  actorUserId?: string | undefined;
  idempotencyKey?: string | undefined;
}

export interface WriteTourPageRequest {
  id: string;
  locale: string;
  version?: number | undefined;
  page?: TourPage | undefined;
}

export interface PublicTourListQuery {
  locale: string;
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
}

export interface PublicTourListResponse {
  items: PublicTourCard[];
}

export interface PublicTourDeparture {
  departureDate: string;
  priceVnd: number;
  id: string;
  code: string;
  childPriceVnd?: number | undefined;
  infantPriceVnd?: number | undefined;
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
}

export interface BulkUpdateInquiriesRequest {
  ids: string[];
  status?: string | undefined;
  ownerUserId?: string | undefined;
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

export const BOOKING_V1_PACKAGE_NAME = 'booking.v1';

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
  listPublicTours(
    request: PublicTourListQuery,
    metadata?: Metadata,
  ): Observable<PublicTourListResponse>;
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
  listPublicTours(
    request: PublicTourListQuery,
    metadata?: Metadata,
  ):
    | Promise<PublicTourListResponse>
    | Observable<PublicTourListResponse>
    | PublicTourListResponse;
  getPublicTour(
    request: PublicTourRequest,
    metadata?: Metadata,
  ):
    Promise<PublicTourDetail> | Observable<PublicTourDetail> | PublicTourDetail;
}

export const CATALOG_SERVICE_NAME = 'CatalogService';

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

export const CATALOG_SERVICE_METHODS = {
  LIST_TOURS: 'ListTours',
  GET_TOUR: 'GetTour',
  CREATE_TOUR: 'CreateTour',
  SAVE_TOUR_DRAFT: 'SaveTourDraft',
  PUBLISH_TOUR: 'PublishTour',
  UPDATE_TOUR_GUEST_AGE_RULES: 'UpdateTourGuestAgeRules',
  BULK_DELETE_TOURS: 'BulkDeleteTours',
  LIST_PUBLIC_TOURS: 'ListPublicTours',
  GET_PUBLIC_TOUR: 'GetPublicTour',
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

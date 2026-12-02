import type { Metadata } from '@grpc/grpc-js';
import { Observable } from 'rxjs';

export const protobufPackage = 'booking.v1';

export const protobufFileName = 'booking/v1/booking.proto';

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
}

export interface CreateManagedInquiryRequest {
  contact?: InquiryContact | undefined;
  processing?: InquiryProcessing | undefined;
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
    request: InquiryContact,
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
    request: InquiryContact,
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

export const INQUIRY_SERVICE_METHODS = {
  CREATE_PUBLIC_INQUIRY: 'CreatePublicInquiry',
  CREATE_MANAGED_INQUIRY: 'CreateManagedInquiry',
  LIST_INQUIRIES: 'ListInquiries',
  DELETE_INQUIRY: 'DeleteInquiry',
  BULK_DELETE_INQUIRIES: 'BulkDeleteInquiries',
  GET_INQUIRY: 'GetInquiry',
  UPDATE_INQUIRY: 'UpdateInquiry',
  BULK_UPDATE_INQUIRIES: 'BulkUpdateInquiries',
  GET_INQUIRY_OVERVIEW: 'GetInquiryOverview',
} as const;

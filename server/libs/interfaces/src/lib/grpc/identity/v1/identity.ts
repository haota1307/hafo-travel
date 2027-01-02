import type { Metadata } from '@grpc/grpc-js';
import { Observable } from 'rxjs';

import { MediaImage } from '../../media/v1/media';
import { EmailLookup, PreparedEmail } from '../../notification/v1/notification';

export const protobufPackage = 'identity.v1';

export const protobufFileName = 'identity/v1/identity.proto';

export interface WebsitePageListRequest {
  locale: string;
  page: number;
  limit: number;
  search?: string | undefined;
  viStatus: string[];
  enStatus: string[];
  ownerIds: string[];
  archived: boolean;
  sortBy?: string | undefined;
  sortOrder?: string | undefined;
  includeDeleted?: boolean | undefined;
}

export interface WebsitePageTarget {
  id: string;
  locale: string;
  actorUserId?: string | undefined;
}

export interface CreateWebsitePageRequest {
  title: string;
  idempotencyKey?: string | undefined;
  actorUserId?: string | undefined;
}

export interface WriteWebsitePageRequest {
  id: string;
  locale: string;
  version: number;
  page?: WebsitePageContent | undefined;
  publish: boolean;
  actorUserId?: string | undefined;
}

export interface ArchiveWebsitePageRequest {
  id: string;
  archived: boolean;
  actorUserId?: string | undefined;
}

export interface SetWebsitePageOwnerRequest {
  id: string;
  ownerId?: string | undefined;
  actorUserId?: string | undefined;
}

export type ListWebsitePageOwnersRequest = Record<string, never>;

export interface PublicWebsitePageRequest {
  key: string;
  locale: string;
  kind: string;
}

export interface WebsiteLocaleRequest {
  locale: string;
}

export interface WebsiteContentResult {
  ok: boolean;
}

export interface WebsiteContentFields {
  values: {
    [key: string]: string;
  };
}

export interface WebsiteContentFields_ValuesEntry {
  key: string;
  value: string;
}

export interface WebsiteContentLink {
  label: string;
  href: string;
  pageId: string;
}

export interface WebsiteContentBlock {
  id: string;
  type: string;
  hidden: boolean;
  title: string;
  text: string;
  image: string;
  fields: {
    [key: string]: string;
  };
  items: WebsiteContentFields[];
  links: WebsiteContentLink[];
}

export interface WebsiteContentBlock_FieldsEntry {
  key: string;
  value: string;
}

export interface WebsitePageContent {
  title: string;
  slug: string;
  description: string;
  blocks: WebsiteContentBlock[];
}

export interface WebsitePageLocaleState {
  locale: string;
  version: number;
  publishedVersion?: number | undefined;
}

export interface WebsitePageSummary {
  id: string;
  key: string;
  kind: string;
  title: string;
  path: string;
  ownerId?: string | undefined;
  ownerName?: string | undefined;
  archived: boolean;
  locales: WebsitePageLocaleState[];
  updatedAt: string;
}

export interface WebsitePageDetail {
  summary?: WebsitePageSummary | undefined;
  locale: string;
  version: number;
  page?: WebsitePageContent | undefined;
}

export interface WebsitePageListResponse {
  items: WebsitePageSummary[];
  total: number;
}

export interface WebsitePageOwner {
  id: string;
  name: string;
}

export interface WebsitePageOwners {
  items: WebsitePageOwner[];
}

export interface PublicWebsitePage {
  id: string;
  key: string;
  locale: string;
  page?: WebsitePageContent | undefined;
  path: string;
  localizedPaths: {
    [key: string]: string;
  };
  redirect: boolean;
}

export interface PublicWebsitePage_LocalizedPathsEntry {
  key: string;
  value: string;
}

export interface WebsitePublicLinks {
  paths: {
    [key: string]: string;
  };
}

export interface WebsitePublicLinks_PathsEntry {
  key: string;
  value: string;
}

export interface CreateUserRequest {
  email: string;
  roles: string[];
  actorUserId?: string | undefined;
  fullName: string;
}

export interface CreateUserResponse {
  message: string;
}

export interface ListReviewAuthorsRequest {
  userIds: string[];
}

export interface ReviewAuthor {
  userId: string;
  fullName: string;
  avatarUrl?: string | undefined;
}

export interface ListReviewAuthorsResponse {
  items: ReviewAuthor[];
}

export interface GetUserByIdRequest {
  userId: string;
  includePhoneNumber?: boolean | undefined;
}

export interface GetUserByIdResponse {
  user?: UserProfile | undefined;
  locked?: boolean | undefined;
}

export interface UserProfile {
  id: string;
  userId: string;
  email: string;
  roles: RoleProfile[];
  createdAt: string;
  updatedAt: string;
  phoneNumber?: string | undefined;
  avatar?: MediaImage | undefined;
  fullName: string;
}

export interface ListDepartureOperatorsRequest {
  userId?: string | undefined;
}

export interface DepartureOperator {
  userId: string;
  name: string;
}

export interface ListDepartureOperatorsResponse {
  items: DepartureOperator[];
}

export interface ListStaffPermissionsRequest {
  userId?: string | undefined;
  permissions: string[];
}

export interface StaffPermissions {
  userId: string;
  permissions: string[];
  administrator: boolean;
}

export interface ListStaffPermissionsResponse {
  items: StaffPermissions[];
}

export interface ListInquiryOwnersRequest {
  userId?: string | undefined;
}

export interface InquiryOwner {
  userId: string;
  name: string;
}

export interface ListInquiryOwnersResponse {
  items: InquiryOwner[];
}

export interface RoleProfile {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  createdAt: string;
  updatedAt: string;
  displayName?: string | undefined;
  memberCount?: number | undefined;
  displayNameVi?: string | undefined;
  displayNameEn?: string | undefined;
  disabledAt?: string | undefined;
}

export interface SetUserRolesRequest {
  userId: string;
  roles: string[];
  actorUserId?: string | undefined;
}

export interface ListCustomersRequest {
  page: number;
  limit: number;
  search?: string | undefined;
  statuses: string[];
  sort?: ListSortOptions | undefined;
}

export interface InviteCustomerRequest {
  email: string;
  locale: string;
  actorUserId: string;
  fullName: string;
}

export interface CustomerStatusCount {
  status: string;
  count: number;
}

export interface CustomerAccount {
  userId: string;
  email: string;
  status: string;
  createdAt: string;
  phoneNumber?: string | undefined;
  supportStaffId?: string | undefined;
  supportStaff?: CustomerSupportStaff | undefined;
  fullName: string;
  invitationDelivery?: string | undefined;
  invitationResendAt?: string | undefined;
}

export interface CustomerSupportStaff {
  userId: string;
  fullName: string;
}

export type ListCustomerSupportStaffRequest = Record<string, never>;

export interface ListCustomerSupportStaffResponse {
  items: CustomerSupportStaff[];
}

export interface ListCustomersResponse {
  customers: CustomerAccount[];
  total: number;
  statusCounts: CustomerStatusCount[];
}

export interface CustomerOverviewQuery {
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
  granularity: string;
}

export interface CustomerOverviewBucket {
  start: string;
  count: number;
}

export interface CustomerOverview {
  current: number;
  previous: number;
  buckets: CustomerOverviewBucket[];
}

export interface InternalUserRole {
  id: string;
  name: string;
  displayName?: string | undefined;
  displayNameVi?: string | undefined;
  displayNameEn?: string | undefined;
}

export interface InternalUser {
  userId: string;
  email: string;
  role?: InternalUserRole | undefined;
  status: string;
  accessProtected: boolean;
  createdAt: string;
  updatedAt: string;
  birthDate?: string | undefined;
  phoneNumber?: string | undefined;
  address?: string | undefined;
  avatar?: MediaImage | undefined;
  supportStaffId?: string | undefined;
  supportStaff?: CustomerSupportStaff | undefined;
  fullName: string;
  invitationDelivery?: string | undefined;
  invitationResendAt?: string | undefined;
}

export interface ListSortOptions {
  sortBy: string;
  sortOrder?: string | undefined;
  locale?: string | undefined;
}

export interface ListInternalUsersRequest {
  actorUserId: string;
  sort?: ListSortOptions | undefined;
  userIds: string[];
}

export interface ListInternalUsersResponse {
  users: InternalUser[];
}

export interface InternalUserTarget {
  userId: string;
  actorUserId: string;
}

export interface InternalUserResponse {
  user?: InternalUser | undefined;
}

export interface UpdateInternalUserRequest {
  userId: string;
  actorUserId: string;
  birthDate?: string | undefined;
  phoneNumber?: string | undefined;
  address?: string | undefined;
  avatarMediaId?: string | undefined;
  fullName?: string | undefined;
}

export interface UpdateCustomerRequest {
  userId: string;
  actorUserId: string;
  birthDate?: string | undefined;
  phoneNumber?: string | undefined;
  address?: string | undefined;
  supportStaffId?: string | undefined;
  fullName?: string | undefined;
  avatarMediaId?: string | undefined;
}

export interface SetInternalUserRoleRequest {
  userId: string;
  actorUserId: string;
  roles: string[];
}

export interface SetInternalUserStatusRequest {
  userId: string;
  actorUserId: string;
  locked: boolean;
}

export interface SetAccountsStatusRequest {
  userIds: string[];
  actorUserId: string;
  locked?: boolean | undefined;
}

export interface SetInternalUsersRoleRequest {
  userIds: string[];
  actorUserId: string;
  roleId: string;
}

export interface DeleteInternalUsersRequest {
  userIds: string[];
  actorUserId: string;
}

export interface AccountBulkResult {
  updatedCount: number;
}

export interface InviteInternalUserRequest {
  email: string;
  roles: string[];
  locale: string;
  actorUserId: string;
  fullName: string;
}

export interface ResendInternalUserInvitationRequest {
  userId: string;
  actorUserId: string;
  locale: string;
}

export interface InternalUserInvitationResponse {
  user?: InternalUser | undefined;
  invitationDelivery: string;
}

export interface ListRolesRequest {
  sort?: ListSortOptions | undefined;
}

export interface ListRolesResponse {
  roles: RoleProfile[];
}

export interface RoleIdRequest {
  id: string;
  includeMemberCount?: boolean | undefined;
  actorUserId?: string | undefined;
}

export interface CreateRoleRequest {
  name: string;
  description: string;
  permissions: string[];
  displayName?: string | undefined;
  displayNameVi?: string | undefined;
  displayNameEn?: string | undefined;
  actorUserId?: string | undefined;
}

export interface UpdateRoleRequest {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  displayName?: string | undefined;
  displayNameVi?: string | undefined;
  displayNameEn?: string | undefined;
  actorUserId?: string | undefined;
}

export interface PatchRoleRequest {
  id: string;
  name?: string | undefined;
  description?: string | undefined;
  displayName?: string | undefined;
  displayNameVi?: string | undefined;
  displayNameEn?: string | undefined;
  grantPermissions: string[];
  revokePermissions: string[];
  actorUserId?: string | undefined;
}

export interface RoleResponse {
  role?: RoleProfile | undefined;
}

export interface SetRolesStatusRequest {
  ids: string[];
  status: string;
  actorUserId?: string | undefined;
}

export interface SetRolesStatusResponse {
  updatedCount: number;
}

export interface DeleteRoleResponse {
  message: string;
}

export interface EmailActionRequest {
  email: string;
  locale: string;
}

export interface VerifyEmailRequest {
  token: string;
  password: string;
  fullName: string;
}

export interface ResetPasswordRequest {
  token: string;
  password: string;
}

export interface GoogleLoginRequest {
  credential: string;
  emailToken?: string | undefined;
  locale?: string | undefined;
}

export type AccountActionResponse = Record<string, never>;

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthTokenPair {
  accessToken: string;
  refreshToken: string;
  accessExpiresIn: number;
  refreshExpiresIn: number;
}

export interface RefreshSessionRequest {
  refreshToken: string;
}

export interface LogoutRequest {
  refreshToken: string;
}

export type LogoutResponse = Record<string, never>;

export type GetSiteSettingsRequest = Record<string, never>;

export interface GetSiteSettingsResponse {
  settings?: SiteSettings | undefined;
}

export interface SiteSettingsValues {
  name: string;
  taglineVi: string;
  taglineEn: string;
  phone: string;
  email: string;
  address: string;
  mapUrl: string;
  zaloUrl: string;
  facebookUrl: string;
  titleVi: string;
  titleEn: string;
  descriptionVi: string;
  descriptionEn: string;
}

export interface AssistantLimits {
  guestDailyLimit: number;
  guestPerMinute: number;
  guestIpDailyLimit: number;
  userDailyLimit: number;
  userPerMinute: number;
}

export interface SiteSettings {
  assistant?: AssistantLimits | undefined;
  version: number;
  values?: SiteSettingsValues | undefined;
  logo?: MediaImage | undefined;
  favicon?: MediaImage | undefined;
  sharingImage?: MediaImage | undefined;
}

export interface UpdateSiteSettingsRequest {
  assistant?: AssistantLimits | undefined;
  version: number;
  values?: SiteSettingsValues | undefined;
  logoMediaId: string;
  faviconMediaId: string;
  sharingImageMediaId: string;
  actorUserId: string;
}

export const IDENTITY_V1_PACKAGE_NAME = 'identity.v1';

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

export interface WebsiteContentServiceClient {
  listWebsitePages(
    request: WebsitePageListRequest,
    metadata?: Metadata,
  ): Observable<WebsitePageListResponse>;
  getWebsitePage(
    request: WebsitePageTarget,
    metadata?: Metadata,
  ): Observable<WebsitePageDetail>;
  createWebsitePage(
    request: CreateWebsitePageRequest,
    metadata?: Metadata,
  ): Observable<WebsitePageDetail>;
  writeWebsitePage(
    request: WriteWebsitePageRequest,
    metadata?: Metadata,
  ): Observable<WebsitePageDetail>;
  unpublishWebsitePage(
    request: WebsitePageTarget,
    metadata?: Metadata,
  ): Observable<WebsiteContentResult>;
  archiveWebsitePage(
    request: ArchiveWebsitePageRequest,
    metadata?: Metadata,
  ): Observable<WebsiteContentResult>;
  setWebsitePageOwner(
    request: SetWebsitePageOwnerRequest,
    metadata?: Metadata,
  ): Observable<WebsiteContentResult>;
  listWebsitePageOwners(
    request: ListWebsitePageOwnersRequest,
    metadata?: Metadata,
  ): Observable<WebsitePageOwners>;
  getPublicWebsitePage(
    request: PublicWebsitePageRequest,
    metadata?: Metadata,
  ): Observable<PublicWebsitePage>;
  listPublicWebsiteLinks(
    request: WebsiteLocaleRequest,
    metadata?: Metadata,
  ): Observable<WebsitePublicLinks>;
}

export interface WebsiteContentServiceController {
  listWebsitePages(
    request: WebsitePageListRequest,
    metadata?: Metadata,
  ):
    | Promise<WebsitePageListResponse>
    | Observable<WebsitePageListResponse>
    | WebsitePageListResponse;
  getWebsitePage(
    request: WebsitePageTarget,
    metadata?: Metadata,
  ):
    | Promise<WebsitePageDetail>
    | Observable<WebsitePageDetail>
    | WebsitePageDetail;
  createWebsitePage(
    request: CreateWebsitePageRequest,
    metadata?: Metadata,
  ):
    | Promise<WebsitePageDetail>
    | Observable<WebsitePageDetail>
    | WebsitePageDetail;
  writeWebsitePage(
    request: WriteWebsitePageRequest,
    metadata?: Metadata,
  ):
    | Promise<WebsitePageDetail>
    | Observable<WebsitePageDetail>
    | WebsitePageDetail;
  unpublishWebsitePage(
    request: WebsitePageTarget,
    metadata?: Metadata,
  ):
    | Promise<WebsiteContentResult>
    | Observable<WebsiteContentResult>
    | WebsiteContentResult;
  archiveWebsitePage(
    request: ArchiveWebsitePageRequest,
    metadata?: Metadata,
  ):
    | Promise<WebsiteContentResult>
    | Observable<WebsiteContentResult>
    | WebsiteContentResult;
  setWebsitePageOwner(
    request: SetWebsitePageOwnerRequest,
    metadata?: Metadata,
  ):
    | Promise<WebsiteContentResult>
    | Observable<WebsiteContentResult>
    | WebsiteContentResult;
  listWebsitePageOwners(
    request: ListWebsitePageOwnersRequest,
    metadata?: Metadata,
  ):
    | Promise<WebsitePageOwners>
    | Observable<WebsitePageOwners>
    | WebsitePageOwners;
  getPublicWebsitePage(
    request: PublicWebsitePageRequest,
    metadata?: Metadata,
  ):
    | Promise<PublicWebsitePage>
    | Observable<PublicWebsitePage>
    | PublicWebsitePage;
  listPublicWebsiteLinks(
    request: WebsiteLocaleRequest,
    metadata?: Metadata,
  ):
    | Promise<WebsitePublicLinks>
    | Observable<WebsitePublicLinks>
    | WebsitePublicLinks;
}

export const WEBSITE_CONTENT_SERVICE_NAME = 'WebsiteContentService';

export interface IdentityServiceClient {
  createUser(
    request: CreateUserRequest,
    metadata?: Metadata,
  ): Observable<CreateUserResponse>;
  listReviewAuthors(
    request: ListReviewAuthorsRequest,
    metadata?: Metadata,
  ): Observable<ListReviewAuthorsResponse>;
  getUserById(
    request: GetUserByIdRequest,
    metadata?: Metadata,
  ): Observable<GetUserByIdResponse>;
  setUserRoles(
    request: SetUserRolesRequest,
    metadata?: Metadata,
  ): Observable<GetUserByIdResponse>;
  getCustomer(
    request: InternalUserTarget,
    metadata?: Metadata,
  ): Observable<InternalUserResponse>;
  updateCustomer(
    request: UpdateCustomerRequest,
    metadata?: Metadata,
  ): Observable<InternalUserResponse>;
  listCustomerSupportStaff(
    request: ListCustomerSupportStaffRequest,
    metadata?: Metadata,
  ): Observable<ListCustomerSupportStaffResponse>;
  setCustomerStatus(
    request: SetInternalUserStatusRequest,
    metadata?: Metadata,
  ): Observable<InternalUserResponse>;
  setCustomersStatus(
    request: SetAccountsStatusRequest,
    metadata?: Metadata,
  ): Observable<AccountBulkResult>;
  inviteCustomer(
    request: InviteCustomerRequest,
    metadata?: Metadata,
  ): Observable<InternalUserInvitationResponse>;
  resendCustomerInvitation(
    request: ResendInternalUserInvitationRequest,
    metadata?: Metadata,
  ): Observable<InternalUserInvitationResponse>;
  listCustomers(
    request: ListCustomersRequest,
    metadata?: Metadata,
  ): Observable<ListCustomersResponse>;
  getCustomerOverview(
    request: CustomerOverviewQuery,
    metadata?: Metadata,
  ): Observable<CustomerOverview>;
  listInternalUsers(
    request: ListInternalUsersRequest,
    metadata?: Metadata,
  ): Observable<ListInternalUsersResponse>;
  listDepartureOperators(
    request: ListDepartureOperatorsRequest,
    metadata?: Metadata,
  ): Observable<ListDepartureOperatorsResponse>;
  listStaffPermissions(
    request: ListStaffPermissionsRequest,
    metadata?: Metadata,
  ): Observable<ListStaffPermissionsResponse>;
  listInquiryOwners(
    request: ListInquiryOwnersRequest,
    metadata?: Metadata,
  ): Observable<ListInquiryOwnersResponse>;
  getInternalUser(
    request: InternalUserTarget,
    metadata?: Metadata,
  ): Observable<InternalUserResponse>;
  updateInternalUser(
    request: UpdateInternalUserRequest,
    metadata?: Metadata,
  ): Observable<InternalUserResponse>;
  setInternalUserRole(
    request: SetInternalUserRoleRequest,
    metadata?: Metadata,
  ): Observable<InternalUserResponse>;
  setInternalUserStatus(
    request: SetInternalUserStatusRequest,
    metadata?: Metadata,
  ): Observable<InternalUserResponse>;
  setInternalUsersStatus(
    request: SetAccountsStatusRequest,
    metadata?: Metadata,
  ): Observable<AccountBulkResult>;
  setInternalUsersRole(
    request: SetInternalUsersRoleRequest,
    metadata?: Metadata,
  ): Observable<AccountBulkResult>;
  deleteInternalUsers(
    request: DeleteInternalUsersRequest,
    metadata?: Metadata,
  ): Observable<AccountBulkResult>;
  inviteInternalUser(
    request: InviteInternalUserRequest,
    metadata?: Metadata,
  ): Observable<InternalUserInvitationResponse>;
  resendInternalUserInvitation(
    request: ResendInternalUserInvitationRequest,
    metadata?: Metadata,
  ): Observable<InternalUserInvitationResponse>;
  acceptInvitation(
    request: ResetPasswordRequest,
    metadata?: Metadata,
  ): Observable<AccountActionResponse>;
  listRoles(
    request: ListRolesRequest,
    metadata?: Metadata,
  ): Observable<ListRolesResponse>;
  getRole(
    request: RoleIdRequest,
    metadata?: Metadata,
  ): Observable<RoleResponse>;
  createRole(
    request: CreateRoleRequest,
    metadata?: Metadata,
  ): Observable<RoleResponse>;
  updateRole(
    request: UpdateRoleRequest,
    metadata?: Metadata,
  ): Observable<RoleResponse>;
  patchRole(
    request: PatchRoleRequest,
    metadata?: Metadata,
  ): Observable<RoleResponse>;
  setRolesStatus(
    request: SetRolesStatusRequest,
    metadata?: Metadata,
  ): Observable<SetRolesStatusResponse>;
  deleteRole(
    request: RoleIdRequest,
    metadata?: Metadata,
  ): Observable<DeleteRoleResponse>;
  register(
    request: EmailActionRequest,
    metadata?: Metadata,
  ): Observable<AccountActionResponse>;
  verifyEmail(
    request: VerifyEmailRequest,
    metadata?: Metadata,
  ): Observable<AccountActionResponse>;
  forgotPassword(
    request: EmailActionRequest,
    metadata?: Metadata,
  ): Observable<AccountActionResponse>;
  resetPassword(
    request: ResetPasswordRequest,
    metadata?: Metadata,
  ): Observable<AccountActionResponse>;
  googleLogin(
    request: GoogleLoginRequest,
    metadata?: Metadata,
  ): Observable<AuthTokenPair>;
  login(request: LoginRequest, metadata?: Metadata): Observable<AuthTokenPair>;
  refreshSession(
    request: RefreshSessionRequest,
    metadata?: Metadata,
  ): Observable<AuthTokenPair>;
  logout(
    request: LogoutRequest,
    metadata?: Metadata,
  ): Observable<LogoutResponse>;
  getSiteSettings(
    request: GetSiteSettingsRequest,
    metadata?: Metadata,
  ): Observable<GetSiteSettingsResponse>;
  updateSiteSettings(
    request: UpdateSiteSettingsRequest,
    metadata?: Metadata,
  ): Observable<SiteSettings>;
}

export interface IdentityServiceController {
  createUser(
    request: CreateUserRequest,
    metadata?: Metadata,
  ):
    | Promise<CreateUserResponse>
    | Observable<CreateUserResponse>
    | CreateUserResponse;
  listReviewAuthors(
    request: ListReviewAuthorsRequest,
    metadata?: Metadata,
  ):
    | Promise<ListReviewAuthorsResponse>
    | Observable<ListReviewAuthorsResponse>
    | ListReviewAuthorsResponse;
  getUserById(
    request: GetUserByIdRequest,
    metadata?: Metadata,
  ):
    | Promise<GetUserByIdResponse>
    | Observable<GetUserByIdResponse>
    | GetUserByIdResponse;
  setUserRoles(
    request: SetUserRolesRequest,
    metadata?: Metadata,
  ):
    | Promise<GetUserByIdResponse>
    | Observable<GetUserByIdResponse>
    | GetUserByIdResponse;
  getCustomer(
    request: InternalUserTarget,
    metadata?: Metadata,
  ):
    | Promise<InternalUserResponse>
    | Observable<InternalUserResponse>
    | InternalUserResponse;
  updateCustomer(
    request: UpdateCustomerRequest,
    metadata?: Metadata,
  ):
    | Promise<InternalUserResponse>
    | Observable<InternalUserResponse>
    | InternalUserResponse;
  listCustomerSupportStaff(
    request: ListCustomerSupportStaffRequest,
    metadata?: Metadata,
  ):
    | Promise<ListCustomerSupportStaffResponse>
    | Observable<ListCustomerSupportStaffResponse>
    | ListCustomerSupportStaffResponse;
  setCustomerStatus(
    request: SetInternalUserStatusRequest,
    metadata?: Metadata,
  ):
    | Promise<InternalUserResponse>
    | Observable<InternalUserResponse>
    | InternalUserResponse;
  setCustomersStatus(
    request: SetAccountsStatusRequest,
    metadata?: Metadata,
  ):
    | Promise<AccountBulkResult>
    | Observable<AccountBulkResult>
    | AccountBulkResult;
  inviteCustomer(
    request: InviteCustomerRequest,
    metadata?: Metadata,
  ):
    | Promise<InternalUserInvitationResponse>
    | Observable<InternalUserInvitationResponse>
    | InternalUserInvitationResponse;
  resendCustomerInvitation(
    request: ResendInternalUserInvitationRequest,
    metadata?: Metadata,
  ):
    | Promise<InternalUserInvitationResponse>
    | Observable<InternalUserInvitationResponse>
    | InternalUserInvitationResponse;
  listCustomers(
    request: ListCustomersRequest,
    metadata?: Metadata,
  ):
    | Promise<ListCustomersResponse>
    | Observable<ListCustomersResponse>
    | ListCustomersResponse;
  getCustomerOverview(
    request: CustomerOverviewQuery,
    metadata?: Metadata,
  ):
    Promise<CustomerOverview> | Observable<CustomerOverview> | CustomerOverview;
  listInternalUsers(
    request: ListInternalUsersRequest,
    metadata?: Metadata,
  ):
    | Promise<ListInternalUsersResponse>
    | Observable<ListInternalUsersResponse>
    | ListInternalUsersResponse;
  listDepartureOperators(
    request: ListDepartureOperatorsRequest,
    metadata?: Metadata,
  ):
    | Promise<ListDepartureOperatorsResponse>
    | Observable<ListDepartureOperatorsResponse>
    | ListDepartureOperatorsResponse;
  listStaffPermissions(
    request: ListStaffPermissionsRequest,
    metadata?: Metadata,
  ):
    | Promise<ListStaffPermissionsResponse>
    | Observable<ListStaffPermissionsResponse>
    | ListStaffPermissionsResponse;
  listInquiryOwners(
    request: ListInquiryOwnersRequest,
    metadata?: Metadata,
  ):
    | Promise<ListInquiryOwnersResponse>
    | Observable<ListInquiryOwnersResponse>
    | ListInquiryOwnersResponse;
  getInternalUser(
    request: InternalUserTarget,
    metadata?: Metadata,
  ):
    | Promise<InternalUserResponse>
    | Observable<InternalUserResponse>
    | InternalUserResponse;
  updateInternalUser(
    request: UpdateInternalUserRequest,
    metadata?: Metadata,
  ):
    | Promise<InternalUserResponse>
    | Observable<InternalUserResponse>
    | InternalUserResponse;
  setInternalUserRole(
    request: SetInternalUserRoleRequest,
    metadata?: Metadata,
  ):
    | Promise<InternalUserResponse>
    | Observable<InternalUserResponse>
    | InternalUserResponse;
  setInternalUserStatus(
    request: SetInternalUserStatusRequest,
    metadata?: Metadata,
  ):
    | Promise<InternalUserResponse>
    | Observable<InternalUserResponse>
    | InternalUserResponse;
  setInternalUsersStatus(
    request: SetAccountsStatusRequest,
    metadata?: Metadata,
  ):
    | Promise<AccountBulkResult>
    | Observable<AccountBulkResult>
    | AccountBulkResult;
  setInternalUsersRole(
    request: SetInternalUsersRoleRequest,
    metadata?: Metadata,
  ):
    | Promise<AccountBulkResult>
    | Observable<AccountBulkResult>
    | AccountBulkResult;
  deleteInternalUsers(
    request: DeleteInternalUsersRequest,
    metadata?: Metadata,
  ):
    | Promise<AccountBulkResult>
    | Observable<AccountBulkResult>
    | AccountBulkResult;
  inviteInternalUser(
    request: InviteInternalUserRequest,
    metadata?: Metadata,
  ):
    | Promise<InternalUserInvitationResponse>
    | Observable<InternalUserInvitationResponse>
    | InternalUserInvitationResponse;
  resendInternalUserInvitation(
    request: ResendInternalUserInvitationRequest,
    metadata?: Metadata,
  ):
    | Promise<InternalUserInvitationResponse>
    | Observable<InternalUserInvitationResponse>
    | InternalUserInvitationResponse;
  acceptInvitation(
    request: ResetPasswordRequest,
    metadata?: Metadata,
  ):
    | Promise<AccountActionResponse>
    | Observable<AccountActionResponse>
    | AccountActionResponse;
  listRoles(
    request: ListRolesRequest,
    metadata?: Metadata,
  ):
    | Promise<ListRolesResponse>
    | Observable<ListRolesResponse>
    | ListRolesResponse;
  getRole(
    request: RoleIdRequest,
    metadata?: Metadata,
  ): Promise<RoleResponse> | Observable<RoleResponse> | RoleResponse;
  createRole(
    request: CreateRoleRequest,
    metadata?: Metadata,
  ): Promise<RoleResponse> | Observable<RoleResponse> | RoleResponse;
  updateRole(
    request: UpdateRoleRequest,
    metadata?: Metadata,
  ): Promise<RoleResponse> | Observable<RoleResponse> | RoleResponse;
  patchRole(
    request: PatchRoleRequest,
    metadata?: Metadata,
  ): Promise<RoleResponse> | Observable<RoleResponse> | RoleResponse;
  setRolesStatus(
    request: SetRolesStatusRequest,
    metadata?: Metadata,
  ):
    | Promise<SetRolesStatusResponse>
    | Observable<SetRolesStatusResponse>
    | SetRolesStatusResponse;
  deleteRole(
    request: RoleIdRequest,
    metadata?: Metadata,
  ):
    | Promise<DeleteRoleResponse>
    | Observable<DeleteRoleResponse>
    | DeleteRoleResponse;
  register(
    request: EmailActionRequest,
    metadata?: Metadata,
  ):
    | Promise<AccountActionResponse>
    | Observable<AccountActionResponse>
    | AccountActionResponse;
  verifyEmail(
    request: VerifyEmailRequest,
    metadata?: Metadata,
  ):
    | Promise<AccountActionResponse>
    | Observable<AccountActionResponse>
    | AccountActionResponse;
  forgotPassword(
    request: EmailActionRequest,
    metadata?: Metadata,
  ):
    | Promise<AccountActionResponse>
    | Observable<AccountActionResponse>
    | AccountActionResponse;
  resetPassword(
    request: ResetPasswordRequest,
    metadata?: Metadata,
  ):
    | Promise<AccountActionResponse>
    | Observable<AccountActionResponse>
    | AccountActionResponse;
  googleLogin(
    request: GoogleLoginRequest,
    metadata?: Metadata,
  ): Promise<AuthTokenPair> | Observable<AuthTokenPair> | AuthTokenPair;
  login(
    request: LoginRequest,
    metadata?: Metadata,
  ): Promise<AuthTokenPair> | Observable<AuthTokenPair> | AuthTokenPair;
  refreshSession(
    request: RefreshSessionRequest,
    metadata?: Metadata,
  ): Promise<AuthTokenPair> | Observable<AuthTokenPair> | AuthTokenPair;
  logout(
    request: LogoutRequest,
    metadata?: Metadata,
  ): Promise<LogoutResponse> | Observable<LogoutResponse> | LogoutResponse;
  getSiteSettings(
    request: GetSiteSettingsRequest,
    metadata?: Metadata,
  ):
    | Promise<GetSiteSettingsResponse>
    | Observable<GetSiteSettingsResponse>
    | GetSiteSettingsResponse;
  updateSiteSettings(
    request: UpdateSiteSettingsRequest,
    metadata?: Metadata,
  ): Promise<SiteSettings> | Observable<SiteSettings> | SiteSettings;
}

export const IDENTITY_SERVICE_NAME = 'IdentityService';

export const EMAIL_SOURCE_SERVICE_METHODS = {
  PREPARE_EMAIL: 'PrepareEmail',
} as const;

export const WEBSITE_CONTENT_SERVICE_METHODS = {
  LIST_WEBSITE_PAGES: 'ListWebsitePages',
  GET_WEBSITE_PAGE: 'GetWebsitePage',
  CREATE_WEBSITE_PAGE: 'CreateWebsitePage',
  WRITE_WEBSITE_PAGE: 'WriteWebsitePage',
  UNPUBLISH_WEBSITE_PAGE: 'UnpublishWebsitePage',
  ARCHIVE_WEBSITE_PAGE: 'ArchiveWebsitePage',
  SET_WEBSITE_PAGE_OWNER: 'SetWebsitePageOwner',
  LIST_WEBSITE_PAGE_OWNERS: 'ListWebsitePageOwners',
  GET_PUBLIC_WEBSITE_PAGE: 'GetPublicWebsitePage',
  LIST_PUBLIC_WEBSITE_LINKS: 'ListPublicWebsiteLinks',
} as const;

export const IDENTITY_SERVICE_METHODS = {
  CREATE_USER: 'CreateUser',
  LIST_REVIEW_AUTHORS: 'ListReviewAuthors',
  GET_USER_BY_ID: 'GetUserById',
  SET_USER_ROLES: 'SetUserRoles',
  GET_CUSTOMER: 'GetCustomer',
  UPDATE_CUSTOMER: 'UpdateCustomer',
  LIST_CUSTOMER_SUPPORT_STAFF: 'ListCustomerSupportStaff',
  SET_CUSTOMER_STATUS: 'SetCustomerStatus',
  SET_CUSTOMERS_STATUS: 'SetCustomersStatus',
  INVITE_CUSTOMER: 'InviteCustomer',
  RESEND_CUSTOMER_INVITATION: 'ResendCustomerInvitation',
  LIST_CUSTOMERS: 'ListCustomers',
  GET_CUSTOMER_OVERVIEW: 'GetCustomerOverview',
  LIST_INTERNAL_USERS: 'ListInternalUsers',
  LIST_DEPARTURE_OPERATORS: 'ListDepartureOperators',
  LIST_STAFF_PERMISSIONS: 'ListStaffPermissions',
  LIST_INQUIRY_OWNERS: 'ListInquiryOwners',
  GET_INTERNAL_USER: 'GetInternalUser',
  UPDATE_INTERNAL_USER: 'UpdateInternalUser',
  SET_INTERNAL_USER_ROLE: 'SetInternalUserRole',
  SET_INTERNAL_USER_STATUS: 'SetInternalUserStatus',
  SET_INTERNAL_USERS_STATUS: 'SetInternalUsersStatus',
  SET_INTERNAL_USERS_ROLE: 'SetInternalUsersRole',
  DELETE_INTERNAL_USERS: 'DeleteInternalUsers',
  INVITE_INTERNAL_USER: 'InviteInternalUser',
  RESEND_INTERNAL_USER_INVITATION: 'ResendInternalUserInvitation',
  ACCEPT_INVITATION: 'AcceptInvitation',
  LIST_ROLES: 'ListRoles',
  GET_ROLE: 'GetRole',
  CREATE_ROLE: 'CreateRole',
  UPDATE_ROLE: 'UpdateRole',
  PATCH_ROLE: 'PatchRole',
  SET_ROLES_STATUS: 'SetRolesStatus',
  DELETE_ROLE: 'DeleteRole',
  REGISTER: 'Register',
  VERIFY_EMAIL: 'VerifyEmail',
  FORGOT_PASSWORD: 'ForgotPassword',
  RESET_PASSWORD: 'ResetPassword',
  GOOGLE_LOGIN: 'GoogleLogin',
  LOGIN: 'Login',
  REFRESH_SESSION: 'RefreshSession',
  LOGOUT: 'Logout',
  GET_SITE_SETTINGS: 'GetSiteSettings',
  UPDATE_SITE_SETTINGS: 'UpdateSiteSettings',
} as const;

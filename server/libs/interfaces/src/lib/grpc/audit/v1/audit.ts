import type { Metadata } from '@grpc/grpc-js';
import { Observable } from 'rxjs';

export const protobufPackage = 'audit.v1';

export const protobufFileName = 'audit/v1/audit.proto';

export interface AuditActor {
  userId: string;
  displayName?: string | undefined;
}

export interface AuditTarget {
  type: string;
  id: string;
  displayName?: string | undefined;
  displayNameVi?: string | undefined;
  displayNameEn?: string | undefined;
}

export interface AuditRoleReference {
  id: string;
  name: string;
  displayName?: string | undefined;
  displayNameVi?: string | undefined;
  displayNameEn?: string | undefined;
}

export interface AuditRoleSnapshot {
  name: string;
  description: string;
  permissions: string[];
  displayName?: string | undefined;
  displayNameVi?: string | undefined;
  displayNameEn?: string | undefined;
}

export interface AuditTextChange {
  before?: string | undefined;
  after?: string | undefined;
}

export interface AuditPermissionChange {
  added: string[];
  removed: string[];
}

export interface AuditRoleUpdate {
  name?: AuditTextChange | undefined;
  description?: AuditTextChange | undefined;
  permissions?: AuditPermissionChange | undefined;
  displayName?: AuditTextChange | undefined;
  displayNameVi?: AuditTextChange | undefined;
  displayNameEn?: AuditTextChange | undefined;
  status?: AuditTextChange | undefined;
}

export interface AuditUserRoleChange {
  before?: AuditRoleReference | undefined;
  after?: AuditRoleReference | undefined;
}

export interface AuditUserUpdate {
  firstName?: AuditTextChange | undefined;
  lastName?: AuditTextChange | undefined;
  birthDateChanged?: boolean | undefined;
  phoneNumberChanged?: boolean | undefined;
  addressChanged?: boolean | undefined;
  avatarChanged?: boolean | undefined;
  supportStaffChanged?: boolean | undefined;
  fullName?: AuditTextChange | undefined;
}

export interface AuditUserStatusChange {
  before: string;
  after: string;
}

export interface AuditChanges {
  roleCreated?: AuditRoleSnapshot | undefined;
  roleUpdated?: AuditRoleUpdate | undefined;
  roleDeleted?: AuditRoleSnapshot | undefined;
  userCreated?: AuditRoleReference | undefined;
  userRolesAssigned?: AuditUserRoleChange | undefined;
  userUpdated?: AuditUserUpdate | undefined;
  userStatusChanged?: AuditUserStatusChange | undefined;
}

export interface AuditEvent {
  eventId: string;
  schemaVersion: number;
  source: string;
  occurredAt: string;
  actor?: AuditActor | undefined;
  action: string;
  target?: AuditTarget | undefined;
  changes?: AuditChanges | undefined;
  processId: string;
}

export interface AppendAuditEventRequest {
  event?: AuditEvent | undefined;
}

export interface AppendAuditEventResponse {
  eventId: string;
  duplicate: boolean;
}

export interface AuditListSortOptions {
  sortBy: string;
  sortOrder?: string | undefined;
  locale?: string | undefined;
}

export interface ListAuditEventsRequest {
  from?: string | undefined;
  to?: string | undefined;
  action?: string | undefined;
  actorUserId?: string | undefined;
  target?: AuditTarget | undefined;
  limit?: number | undefined;
  cursor?: string | undefined;
  page?: number | undefined;
  actions: string[];
  search?: string | undefined;
  sort?: AuditListSortOptions | undefined;
}

export interface AuditActionCount {
  action: string;
  count: number;
}

export interface ListAuditEventsResponse {
  events: AuditEvent[];
  nextCursor?: string | undefined;
  total?: number | undefined;
  actionCounts: AuditActionCount[];
}

export const AUDIT_V1_PACKAGE_NAME = 'audit.v1';

export interface AuditServiceClient {
  appendAuditEvent(
    request: AppendAuditEventRequest,
    metadata?: Metadata,
  ): Observable<AppendAuditEventResponse>;
  listAuditEvents(
    request: ListAuditEventsRequest,
    metadata?: Metadata,
  ): Observable<ListAuditEventsResponse>;
}

export interface AuditServiceController {
  appendAuditEvent(
    request: AppendAuditEventRequest,
    metadata?: Metadata,
  ):
    | Promise<AppendAuditEventResponse>
    | Observable<AppendAuditEventResponse>
    | AppendAuditEventResponse;
  listAuditEvents(
    request: ListAuditEventsRequest,
    metadata?: Metadata,
  ):
    | Promise<ListAuditEventsResponse>
    | Observable<ListAuditEventsResponse>
    | ListAuditEventsResponse;
}

export const AUDIT_SERVICE_NAME = 'AuditService';

export const AUDIT_SERVICE_METHODS = {
  APPEND_AUDIT_EVENT: 'AppendAuditEvent',
  LIST_AUDIT_EVENTS: 'ListAuditEvents',
} as const;

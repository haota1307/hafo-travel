import type { Metadata } from '@grpc/grpc-js';
import { Observable } from 'rxjs';

export const protobufPackage = 'notification.v1';

export const protobufFileName = 'notification/v1/notification.proto';

export interface GetNotificationPreferencesRequest {
  userId: string;
}

export interface NotificationPreferences {
  toast: boolean;
  sound: boolean;
  newInquiries: boolean;
  newBookings: boolean;
  reminders: boolean;
}

export interface SaveNotificationPreferencesRequest {
  userId: string;
  preferences?: NotificationPreferences | undefined;
}

export interface ListNotificationsRequest {
  userId: string;
  page?: number | undefined;
  limit?: number | undefined;
  status?: string | undefined;
  type?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
}

export interface NotificationTarget {
  kind: string;
  id: string;
}

export interface NotificationItem {
  id: string;
  type: string;
  priority: string;
  occurredAt: string;
  readAt?: string | undefined;
  target?: NotificationTarget | undefined;
  data: {
    [key: string]: string;
  };
}

export interface NotificationItem_DataEntry {
  key: string;
  value: string;
}

export interface ListNotificationsResponse {
  items: NotificationItem[];
  total: number;
  unreadCount: number;
}

export interface SetNotificationReadRequest {
  userId: string;
  id: string;
  read: boolean;
}

export interface NotificationCount {
  unreadCount: number;
}

export interface UpdateNotificationHistoryRequest {
  userId: string;
  action: string;
  id?: string | undefined;
}

export interface SendEmailRequest {
  to: string;
  subject: string;
  text?: string | undefined;
  html?: string | undefined;
  idempotencyKey: string;
}

export interface SendEmailResponse {
  emailId: string;
}

export const NOTIFICATION_V1_PACKAGE_NAME = 'notification.v1';

export interface NotificationServiceClient {
  getNotificationPreferences(
    request: GetNotificationPreferencesRequest,
    metadata?: Metadata,
  ): Observable<NotificationPreferences>;
  saveNotificationPreferences(
    request: SaveNotificationPreferencesRequest,
    metadata?: Metadata,
  ): Observable<NotificationPreferences>;
  listNotifications(
    request: ListNotificationsRequest,
    metadata?: Metadata,
  ): Observable<ListNotificationsResponse>;
  setNotificationRead(
    request: SetNotificationReadRequest,
    metadata?: Metadata,
  ): Observable<NotificationCount>;
  updateNotificationHistory(
    request: UpdateNotificationHistoryRequest,
    metadata?: Metadata,
  ): Observable<NotificationCount>;
  sendEmail(
    request: SendEmailRequest,
    metadata?: Metadata,
  ): Observable<SendEmailResponse>;
}

export interface NotificationServiceController {
  getNotificationPreferences(
    request: GetNotificationPreferencesRequest,
    metadata?: Metadata,
  ):
    | Promise<NotificationPreferences>
    | Observable<NotificationPreferences>
    | NotificationPreferences;
  saveNotificationPreferences(
    request: SaveNotificationPreferencesRequest,
    metadata?: Metadata,
  ):
    | Promise<NotificationPreferences>
    | Observable<NotificationPreferences>
    | NotificationPreferences;
  listNotifications(
    request: ListNotificationsRequest,
    metadata?: Metadata,
  ):
    | Promise<ListNotificationsResponse>
    | Observable<ListNotificationsResponse>
    | ListNotificationsResponse;
  setNotificationRead(
    request: SetNotificationReadRequest,
    metadata?: Metadata,
  ):
    | Promise<NotificationCount>
    | Observable<NotificationCount>
    | NotificationCount;
  updateNotificationHistory(
    request: UpdateNotificationHistoryRequest,
    metadata?: Metadata,
  ):
    | Promise<NotificationCount>
    | Observable<NotificationCount>
    | NotificationCount;
  sendEmail(
    request: SendEmailRequest,
    metadata?: Metadata,
  ):
    | Promise<SendEmailResponse>
    | Observable<SendEmailResponse>
    | SendEmailResponse;
}

export const NOTIFICATION_SERVICE_NAME = 'NotificationService';

export const NOTIFICATION_SERVICE_METHODS = {
  GET_NOTIFICATION_PREFERENCES: 'GetNotificationPreferences',
  SAVE_NOTIFICATION_PREFERENCES: 'SaveNotificationPreferences',
  LIST_NOTIFICATIONS: 'ListNotifications',
  SET_NOTIFICATION_READ: 'SetNotificationRead',
  UPDATE_NOTIFICATION_HISTORY: 'UpdateNotificationHistory',
  SEND_EMAIL: 'SendEmail',
} as const;

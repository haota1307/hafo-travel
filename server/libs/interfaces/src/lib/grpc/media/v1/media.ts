import type { Metadata } from '@grpc/grpc-js';
import { Observable } from 'rxjs';

export const protobufPackage = 'media.v1';

export const protobufFileName = 'media/v1/media.proto';

export interface CreateUploadRequest {
  actorUserId: string;
  mimeType: string;
  bytes: number;
}

export interface CreateUploadResponse {
  mediaId: string;
  uploadUrl: string;
  fields: {
    [key: string]: string;
  };
  expiresAt: string;
}

export interface CreateUploadResponse_FieldsEntry {
  key: string;
  value: string;
}

export interface ConfirmUploadRequest {
  mediaId: string;
  actorUserId: string;
}

export interface GetMediaByIdRequest {
  mediaId: string;
}

export interface MediaImage {
  mediaId: string;
  url: string;
  format: string;
  bytes: number;
  width: number;
  height: number;
}

export const MEDIA_V1_PACKAGE_NAME = 'media.v1';

export interface MediaServiceClient {
  createUpload(
    request: CreateUploadRequest,
    metadata?: Metadata,
  ): Observable<CreateUploadResponse>;
  confirmUpload(
    request: ConfirmUploadRequest,
    metadata?: Metadata,
  ): Observable<MediaImage>;
  getMediaById(
    request: GetMediaByIdRequest,
    metadata?: Metadata,
  ): Observable<MediaImage>;
}

export interface MediaServiceController {
  createUpload(
    request: CreateUploadRequest,
    metadata?: Metadata,
  ):
    | Promise<CreateUploadResponse>
    | Observable<CreateUploadResponse>
    | CreateUploadResponse;
  confirmUpload(
    request: ConfirmUploadRequest,
    metadata?: Metadata,
  ): Promise<MediaImage> | Observable<MediaImage> | MediaImage;
  getMediaById(
    request: GetMediaByIdRequest,
    metadata?: Metadata,
  ): Promise<MediaImage> | Observable<MediaImage> | MediaImage;
}

export const MEDIA_SERVICE_NAME = 'MediaService';

export const MEDIA_SERVICE_METHODS = {
  CREATE_UPLOAD: 'CreateUpload',
  CONFIRM_UPLOAD: 'ConfirmUpload',
  GET_MEDIA_BY_ID: 'GetMediaById',
} as const;

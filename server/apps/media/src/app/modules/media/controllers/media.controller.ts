import type { Metadata, ServerUnaryCall } from '@grpc/grpc-js';
import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  type ConfirmUploadRequest,
  type CreateUploadRequest,
  type GetMediaByIdRequest,
  type MediaImage,
  MEDIA_SERVICE_METHODS,
  MEDIA_SERVICE_NAME,
} from '@common/interfaces/grpc/media/v1/media';
import { grpcCallContext } from '@common/utils/rpc.util';

import { MediaService } from '@media/services/media.service';

@Controller()
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @GrpcMethod(MEDIA_SERVICE_NAME, MEDIA_SERVICE_METHODS.CREATE_UPLOAD)
  createUpload(request: CreateUploadRequest) {
    return this.mediaService.createUpload(request);
  }

  @GrpcMethod(MEDIA_SERVICE_NAME, MEDIA_SERVICE_METHODS.CONFIRM_UPLOAD)
  confirmUpload(
    request: ConfirmUploadRequest,
    metadata: Metadata,
    call: ServerUnaryCall<ConfirmUploadRequest, MediaImage>,
  ) {
    return this.mediaService.confirmUpload(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(MEDIA_SERVICE_NAME, MEDIA_SERVICE_METHODS.GET_MEDIA_BY_ID)
  getMediaById(request: GetMediaByIdRequest) {
    return this.mediaService.getMediaById(request.mediaId);
  }
}

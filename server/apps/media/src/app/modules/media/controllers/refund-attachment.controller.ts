import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  MEDIA_SERVICE_METHODS,
  MEDIA_SERVICE_NAME,
  type GetMediaByIdRequest,
  type ResolveRefundAttachmentsRequest,
  type StoreRefundAttachmentRequest,
} from '@common/interfaces/grpc/media/v1/media';

import { RefundAttachmentService } from '@media/services/refund-attachment.service';

@Controller()
export class RefundAttachmentController {
  constructor(private readonly attachments: RefundAttachmentService) {}

  @GrpcMethod(MEDIA_SERVICE_NAME, MEDIA_SERVICE_METHODS.STORE_REFUND_ATTACHMENT)
  store(request: StoreRefundAttachmentRequest) {
    return this.attachments.store(request);
  }

  @GrpcMethod(
    MEDIA_SERVICE_NAME,
    MEDIA_SERVICE_METHODS.RESOLVE_REFUND_ATTACHMENTS,
  )
  async resolve(request: ResolveRefundAttachmentsRequest) {
    return { attachments: await this.attachments.resolve(request) };
  }

  @GrpcMethod(MEDIA_SERVICE_NAME, MEDIA_SERVICE_METHODS.READ_REFUND_ATTACHMENT)
  read({ mediaId }: GetMediaByIdRequest) {
    return this.attachments.read(mediaId);
  }
}

import {
  BadRequestException,
  Inject,
  Injectable,
  type OnModuleInit,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { isUUID } from 'class-validator';
import { firstValueFrom } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { REFUND_ATTACHMENT_LIMIT } from '@common/constants/refund-attachment.constants';
import {
  MEDIA_SERVICE_NAME,
  type MediaServiceClient,
} from '@common/interfaces/grpc/media/v1/media';
import type { RefundAttachment } from '@common/interfaces/grpc/payment/v1/payment';
import { requestGrpc, type GrpcCallContext } from '@common/utils/rpc.util';

@Injectable()
export class RefundAttachmentService implements OnModuleInit {
  private media: MediaServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.MEDIA_SERVICE) private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.media = this.client.getService<MediaServiceClient>(MEDIA_SERVICE_NAME);
  }

  async resolve(
    attachmentIds: string[] | undefined,
    bookingId: string,
    actorUserId: string,
    context: GrpcCallContext,
    refundId?: string,
  ): Promise<RefundAttachment[]> {
    const mediaIds = attachmentIds?.map((id) => id.toLowerCase()) ?? [];

    if (
      mediaIds.length > REFUND_ATTACHMENT_LIMIT ||
      new Set(mediaIds).size !== mediaIds.length ||
      mediaIds.some((id) => !isUUID(id))
    ) {
      throw new BadRequestException('Invalid refund attachments');
    }

    if (!mediaIds.length) {
      return [];
    }

    const { attachments } = await firstValueFrom(
      requestGrpc(
        this.media.resolveRefundAttachments,
        { mediaIds, bookingId, actorUserId, refundId },
        context,
      ),
    );

    return attachments;
  }
}

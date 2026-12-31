import { ConflictException, NotFoundException } from '@nestjs/common';

import { REFUND_ATTACHMENT_LIMIT } from '@common/constants/refund-attachment.constants';
import type { RefundAttachment } from '@common/interfaces/grpc/payment/v1/payment';

export function newRefundAttachments(
  existing: RefundAttachment[],
  attachments: RefundAttachment[],
) {
  const existingIds = new Set(existing.map(({ mediaId }) => mediaId));
  const newFiles = attachments.filter(
    ({ mediaId }) => !existingIds.has(mediaId),
  );

  if (existing.length + newFiles.length > REFUND_ATTACHMENT_LIMIT) {
    throw new ConflictException('REFUND_ATTACHMENT_LIMIT_EXCEEDED');
  }

  return newFiles;
}

export function requireRefundAttachmentIndex(
  files: RefundAttachment[],
  mediaId: string,
) {
  const index = files.findIndex((file) => file.mediaId === mediaId);

  if (index === -1) {
    throw new NotFoundException('Refund attachment not found');
  }

  return index;
}

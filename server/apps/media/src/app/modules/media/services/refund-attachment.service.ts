import {
  BadRequestException,
  Injectable,
  PayloadTooLargeException,
} from '@nestjs/common';
import { isUUID } from 'class-validator';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';

import {
  REFUND_ATTACHMENT_LIMIT,
  REFUND_ATTACHMENT_MAX_BYTES,
} from '@common/constants/refund-attachment.constants';
import type {
  ResolveRefundAttachmentsRequest,
  StoreRefundAttachmentRequest,
} from '@common/interfaces/grpc/media/v1/media';

import { RefundAttachmentRepository } from '@media/repositories/refund-attachment.repository';

async function validFileType(name: string, mimeType: string, content: Buffer) {
  try {
    if (mimeType === 'application/pdf') {
      if (
        !/\.pdf$/i.test(name) ||
        !/^%PDF-\d\.\d/.test(content.toString('latin1', 0, 8)) ||
        !content.includes('%%EOF')
      ) {
        return false;
      }

      const document = await PDFDocument.load(content, {
        throwOnInvalidObject: true,
        updateMetadata: false,
      });

      return document.getPageCount() > 0;
    }

    const format = /\.(jpe?g|png|webp)$/i
      .exec(name)?.[1]
      .toLowerCase()
      .replace('jpg', 'jpeg');

    if (!format || mimeType !== 'image/' + format) {
      return false;
    }

    const image = sharp(content);
    const metadata = await image.metadata();

    if (metadata.format !== format) {
      return false;
    }

    await image.stats();

    return true;
  } catch {
    return false;
  }
}

@Injectable()
export class RefundAttachmentService {
  constructor(private readonly attachments: RefundAttachmentRepository) {}

  async store(request: StoreRefundAttachmentRequest) {
    const { uploadId, bookingId, actorUserId, mimeType } = request;
    const name = request.name?.trim();
    const content = Buffer.from(request.content ?? []);

    if (content.length > REFUND_ATTACHMENT_MAX_BYTES) {
      throw new PayloadTooLargeException('Refund attachment exceeds 10 MB');
    }

    if (
      !isUUID(uploadId) ||
      !isUUID(bookingId) ||
      !actorUserId ||
      !name ||
      name.length > 255 ||
      /[/\\]/u.test(name) ||
      Array.from(name).some(
        (character) => character < ' ' || character === '\x7f',
      ) ||
      !(await validFileType(name, mimeType, content))
    ) {
      throw new BadRequestException('Invalid refund attachment');
    }

    return this.attachments.store({
      refundId: request.refundId?.toLowerCase(),
      _id: uploadId.toLowerCase(),
      bookingId: bookingId.toLowerCase(),
      uploadedBy: actorUserId,
      uploadedAt: new Date(),
      mimeType,
      name,
      bytes: content.length,
      content,
    });
  }

  resolve({
    mediaIds,
    refundId,
    bookingId,
    actorUserId,
  }: ResolveRefundAttachmentsRequest) {
    const ids = mediaIds?.map((id) => id.toLowerCase()) ?? [];

    if (
      !isUUID(bookingId) ||
      !actorUserId ||
      ids.length > REFUND_ATTACHMENT_LIMIT ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !isUUID(id))
    ) {
      throw new BadRequestException('Invalid refund attachments');
    }

    return this.attachments.resolve(
      ids,
      bookingId.toLowerCase(),
      actorUserId,
      refundId?.toLowerCase(),
    );
  }

  read(mediaId: string) {
    if (!isUUID(mediaId)) {
      throw new BadRequestException('Invalid attachment ID');
    }

    return this.attachments.read(mediaId.toLowerCase());
  }
}

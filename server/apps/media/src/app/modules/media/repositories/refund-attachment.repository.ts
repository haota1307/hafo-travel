import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';

import {
  RefundAttachmentAsset,
  type RefundAttachmentAssetModel,
} from '@common/schemas/refund-attachment.schema';
import { isMongoDuplicateKeyError } from '@common/utils/error.util';

function metadata(asset: RefundAttachmentAsset) {
  const { _id: mediaId, name, mimeType, bytes, uploadedBy, uploadedAt } = asset;

  return {
    mediaId,
    name,
    mimeType,
    bytes,
    uploadedBy,
    uploadedAt: uploadedAt.toISOString(),
  };
}

@Injectable()
export class RefundAttachmentRepository {
  constructor(
    @InjectModel(RefundAttachmentAsset.name)
    private readonly assets: RefundAttachmentAssetModel,
  ) {}

  async store(input: RefundAttachmentAsset) {
    try {
      return metadata(await this.assets.create(input));
    } catch (error) {
      if (!isMongoDuplicateKeyError(error)) {
        throw error;
      }
    }

    const { _id, bookingId, uploadedBy, name, mimeType } = input;
    const existing = await this.assets
      .findOne({
        _id,
        bookingId,
        uploadedBy,
        name,
        mimeType,
        refundId: input.refundId ?? null,
      })
      .select('+content')
      .exec();

    if (!existing || !existing.content.equals(input.content)) {
      throw new ConflictException('REFUND_ATTACHMENT_UPLOAD_CONFLICT');
    }

    return metadata(existing);
  }

  async resolve(
    mediaIds: string[],
    bookingId: string,
    uploadedBy: string,
    refundId?: string,
  ) {
    const assets = await this.assets
      .find({
        _id: { $in: mediaIds },
        bookingId,
        uploadedBy,
        refundId: refundId ? { $in: [null, refundId] } : null,
      })
      .lean()
      .exec();
    const byId = new Map(assets.map((asset) => [asset._id, metadata(asset)]));
    const attachments: ReturnType<typeof metadata>[] = [];
    const missingIds: string[] = [];

    for (const id of mediaIds) {
      const attachment = byId.get(id);

      if (attachment) {
        attachments.push(attachment);
      } else {
        missingIds.push(id);
      }
    }

    if (missingIds.length > 0) {
      throw new NotFoundException(
        `REFUND_ATTACHMENT_UNAVAILABLE:${missingIds.join(',')}`,
      );
    }

    return attachments;
  }

  async read(mediaId: string) {
    const asset = await this.assets.findById(mediaId).select('+content').exec();

    if (!asset) {
      throw new NotFoundException('Refund attachment not found');
    }

    return { content: Buffer.from(asset.content) };
  }
}

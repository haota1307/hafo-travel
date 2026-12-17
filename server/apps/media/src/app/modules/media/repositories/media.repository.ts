import { randomUUID } from 'node:crypto';

import { Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';

import { auditFields } from '@common/audit-delivery/fields';
import { MongoAuditDelivery } from '@common/audit-delivery/mongo';
import {
  type MediaAsset,
  type MediaAssetModel,
  MediaAssetModelName,
  type MediaImageMetadata,
} from '@common/schemas/media-asset.schema';

@Injectable()
export class MediaRepository implements OnModuleInit {
  constructor(
    private readonly audit: MongoAuditDelivery,
    @InjectModel(MediaAssetModelName)
    private readonly mediaAssetModel: MediaAssetModel,
  ) {}

  async onModuleInit() {
    await this.mediaAssetModel.init();
  }

  createPending(
    asset: Pick<
      MediaAsset,
      'mediaId' | 'ownerUserId' | 'publicId' | 'expectedFormat'
    >,
  ) {
    return this.mediaAssetModel.create({ ...asset, status: 'pending' });
  }

  getById(mediaId: string) {
    return this.mediaAssetModel.findOne({ mediaId }).lean().exec();
  }

  markReady(
    mediaId: string,
    ownerUserId: string,
    image: MediaImageMetadata,
    processId: string,
  ) {
    return this.mediaAssetModel.db.transaction(async (session) => {
      const ready = await this.mediaAssetModel
        .findOneAndUpdate(
          { mediaId, ownerUserId, status: 'pending' },
          { $set: { image, status: 'ready' } },
          { returnDocument: 'after', runValidators: true, session },
        )
        .lean()
        .exec();

      if (!ready) {
        return null;
      }

      const action = 'image.confirm';

      await this.audit.enqueueMany(
        [
          {
            eventId: randomUUID(),
            schemaVersion: 1,
            source: 'media',
            occurredAt: ready.updatedAt.toISOString(),
            processId,
            action,
            actor: { type: 'staff', userId: ownerUserId },
            target: { type: 'image', id: mediaId },
            changes: {
              details: {
                fields: auditFields(action, [
                  { name: 'status', before: 'pending', after: ready.status },
                ]),
              },
            },
          },
        ],
        session,
      );

      return ready;
    });
  }
}

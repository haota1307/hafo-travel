import { Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';

import {
  type MediaAsset,
  type MediaAssetModel,
  MediaAssetModelName,
  type MediaImageMetadata,
} from '@common/schemas/media-asset.schema';

@Injectable()
export class MediaRepository implements OnModuleInit {
  constructor(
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

  markReady(mediaId: string, ownerUserId: string, image: MediaImageMetadata) {
    return this.mediaAssetModel
      .findOneAndUpdate(
        { mediaId, ownerUserId, status: 'pending' },
        { $set: { image, status: 'ready' } },
        { returnDocument: 'after', runValidators: true },
      )
      .lean()
      .exec();
  }
}

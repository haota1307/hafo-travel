import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { MongoAuditDelivery } from '@common/audit-delivery/mongo';
import { AuditOutboxDestination } from '@common/schemas/audit-outbox.schema';
import { MediaAssetDestination } from '@common/schemas/media-asset.schema';

import { MediaController } from '@media/controllers/media.controller';
import { CloudinaryProvider } from '@media/providers/cloudinary.provider';
import { RefundAttachmentMediaModule } from '@media/refund-attachment.module';
import { MediaRepository } from '@media/repositories/media.repository';
import { MediaAuditWorker } from '@media/services/media-audit.worker';
import { MediaService } from '@media/services/media.service';

@Module({
  imports: [
    MongooseModule.forFeature([MediaAssetDestination, AuditOutboxDestination]),
    RefundAttachmentMediaModule,
  ],
  controllers: [MediaController, MediaAuditWorker],
  providers: [
    MongoAuditDelivery,
    CloudinaryProvider,
    MediaRepository,
    MediaService,
  ],
})
export class MediaModule {}

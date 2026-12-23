import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { RefundAttachmentAssetDestination } from '@common/schemas/refund-attachment.schema';

import { RefundAttachmentController } from '@media/controllers/refund-attachment.controller';
import { RefundAttachmentRepository } from '@media/repositories/refund-attachment.repository';
import { RefundAttachmentService } from '@media/services/refund-attachment.service';

@Module({
  imports: [MongooseModule.forFeature([RefundAttachmentAssetDestination])],
  controllers: [RefundAttachmentController],
  providers: [RefundAttachmentRepository, RefundAttachmentService],
})
export class RefundAttachmentMediaModule {}

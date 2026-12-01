import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { MediaAssetDestination } from '@common/schemas/media-asset.schema';

import { MediaController } from '@media/controllers/media.controller';
import { CloudinaryProvider } from '@media/providers/cloudinary.provider';
import { MediaRepository } from '@media/repositories/media.repository';
import { MediaService } from '@media/services/media.service';

@Module({
  imports: [MongooseModule.forFeature([MediaAssetDestination])],
  controllers: [MediaController],
  providers: [CloudinaryProvider, MediaRepository, MediaService],
})
export class MediaModule {}

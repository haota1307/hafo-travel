import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { UserModule } from '@identity/user/user.module';

import { WebsiteContentController } from './website-content.controller';
import { WebsiteContentRepository } from './website-content.repository';
import {
  websiteContentCreateModel,
  websiteContentModel,
} from '@identity/website-content/website-content.schema';
import { WebsiteContentService } from './website-content.service';

@Module({
  imports: [
    MongooseModule.forFeature([websiteContentModel, websiteContentCreateModel]),
    UserModule,
  ],
  controllers: [WebsiteContentController],
  providers: [WebsiteContentRepository, WebsiteContentService],
})
export class WebsiteContentModule {}

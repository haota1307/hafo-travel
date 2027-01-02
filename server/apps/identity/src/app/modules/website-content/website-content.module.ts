import { KnowledgeOutboxDestination } from '@common/schemas/knowledge-outbox.schema';
import { PageKnowledgeRepository } from '@identity/website-content/repositories/page-knowledge.repository';
import { PageKnowledgePublisher } from '@identity/website-content/services/page-knowledge.publisher';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import {
  websiteContentCreateModel,
  websiteContentModel,
} from '@common/schemas/website-content.schema';

import { AuditOutboxModule } from '@identity/audit-outbox/audit-outbox.module';
import { UserModule } from '@identity/user/user.module';
import { WebsiteContentController } from '@identity/website-content/controllers/website-content.controller';
import { WebsiteContentRepository } from '@identity/website-content/repositories/website-content.repository';
import { WebsiteContentService } from '@identity/website-content/services/website-content.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      KnowledgeOutboxDestination,
      websiteContentModel,
      websiteContentCreateModel,
    ]),
    AuditOutboxModule,
    UserModule,
  ],
  controllers: [WebsiteContentController],
  providers: [
    PageKnowledgeRepository,
    PageKnowledgePublisher,
    WebsiteContentRepository,
    WebsiteContentService,
  ],
})
export class WebsiteContentModule {}

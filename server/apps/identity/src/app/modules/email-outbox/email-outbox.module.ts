import { Module } from '@nestjs/common';
import { AccountEmailController } from '@identity/email-outbox/account-email.controller';
import { MongooseModule } from '@nestjs/mongoose';

import { AccessTokenModule } from '@common/configuration/access-token.config';

import { EmailOutboxDestination } from '@common/schemas/email-outbox.schema';
import { UserDestination } from '@common/schemas/user.schema';

import { AuditOutboxModule } from '@identity/audit-outbox/audit-outbox.module';
import { AccountEmailService } from '@identity/email-outbox/services/account-email.service';
import { EmailActionTokenService } from '@identity/email-outbox/services/email-action-token.service';
import { EmailOutboxRepository } from '@identity/email-outbox/repositories/email-outbox.repository';
import { EmailOutboxPublisher } from '@identity/email-outbox/services/email-outbox.publisher';
import { EmailOutboxService } from '@identity/email-outbox/services/email-outbox.service';

@Module({
  imports: [
    AccessTokenModule,
    AuditOutboxModule,

    MongooseModule.forFeature([EmailOutboxDestination, UserDestination]),
  ],
  controllers: [AccountEmailController],
  providers: [
    AccountEmailService,
    EmailActionTokenService,
    EmailOutboxRepository,
    EmailOutboxService,
    EmailOutboxPublisher,
  ],
  exports: [EmailActionTokenService, EmailOutboxService],
})
export class EmailOutboxModule {}

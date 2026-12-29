import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { AccessTokenModule } from '@common/configuration/access-token.config';
import { UserDestination } from '@common/schemas/user.schema';

import { AuditOutboxModule } from '@identity/audit-outbox/audit-outbox.module';
import { AuthSessionModule } from '@identity/auth/auth-session.module';
import { AccountController } from '@identity/auth/controllers/account.controller';
import { AuthController } from '@identity/auth/controllers/auth.controller';
import { AccountRepository } from '@identity/auth/repositories/account.repository';
import { AccountService } from '@identity/auth/services/account.service';
import { AuthService } from '@identity/auth/services/auth.service';
import { EmailOutboxModule } from '@identity/email-outbox/email-outbox.module';
import { NotificationOutboxModule } from '@identity/notification-outbox/notification-outbox.module';
import { RoleModule } from '@identity/role/role.module';
import { UserModule } from '@identity/user/user.module';

@Module({
  imports: [
    AccessTokenModule,
    AuditOutboxModule,
    AuthSessionModule,
    EmailOutboxModule,
    NotificationOutboxModule,
    MongooseModule.forFeature([UserDestination]),
    RoleModule,
    UserModule,
  ],
  controllers: [AuthController, AccountController],
  providers: [AuthService, AccountService, AccountRepository],
})
export class AuthModule {}

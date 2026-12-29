import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';
import { MongooseModule } from '@nestjs/mongoose';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';
import { RoleDestination } from '@common/schemas/role.schema';
import { UserDestination } from '@common/schemas/user.schema';

import { AuditOutboxModule } from '@identity/audit-outbox/audit-outbox.module';
import { AuthSessionModule } from '@identity/auth/auth-session.module';
import { EmailOutboxModule } from '@identity/email-outbox/email-outbox.module';
import { NotificationOutboxModule } from '@identity/notification-outbox/notification-outbox.module';
import { RoleModule } from '@identity/role/role.module';
import { CustomerController } from '@identity/user/controllers/customer.controller';
import { InternalUserController } from '@identity/user/controllers/internal-user.controller';
import { UserController } from '@identity/user/controllers/user.controller';
import { ManagedAccountRepository } from '@identity/user/repositories/managed-account.repository';
import { UserRepository } from '@identity/user/repositories/user.repository';
import { AccountInvitationService } from '@identity/user/services/account-invitation.service';
import { AccountProfileService } from '@identity/user/services/account-profile.service';
import { AccountWriteService } from '@identity/user/services/account-write.service';
import { ManagedAccountService } from '@identity/user/services/managed-account.service';
import { UserService } from '@identity/user/services/user.service';

@Module({
  imports: [
    AuditOutboxModule,
    AuthSessionModule,
    EmailOutboxModule,
    NotificationOutboxModule,
    ClientsModule.registerAsync([GrpcProvider(GRPC_SERVICES.MEDIA_SERVICE)]),
    MongooseModule.forFeature([UserDestination, RoleDestination]),
    RoleModule,
  ],
  controllers: [UserController, InternalUserController, CustomerController],
  providers: [
    UserRepository,
    UserService,
    ManagedAccountRepository,
    ManagedAccountService,
    AccountWriteService,
    AccountInvitationService,
    AccountProfileService,
  ],
  exports: [UserService, ManagedAccountService, AccountInvitationService],
})
export class UserModule {}

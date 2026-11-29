import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';
import { MongooseModule } from '@nestjs/mongoose';

import { GrpcProvider, GRPC_SERVICES } from '@common/configuration/grpc.config';
import { AuditOutboxDestination } from '@common/schemas/audit-outbox.schema';
import { UserDestination } from '@common/schemas/user.schema';

import { AuditOutboxRepository } from '@identity/audit-outbox/repositories/audit-outbox.repository';
import { AuditOutboxPublisher } from '@identity/audit-outbox/services/audit-outbox.publisher';
import { AuditOutboxService } from '@identity/audit-outbox/services/audit-outbox.service';

@Module({
  imports: [
    ClientsModule.registerAsync([GrpcProvider(GRPC_SERVICES.AUDIT_SERVICE)]),
    MongooseModule.forFeature([AuditOutboxDestination, UserDestination]),
  ],
  providers: [AuditOutboxRepository, AuditOutboxService, AuditOutboxPublisher],
  exports: [AuditOutboxService],
})
export class AuditOutboxModule {}

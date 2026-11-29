import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';

import { AuditController } from '@bff/audit/controllers/audit.controller';

@Module({
  imports: [
    ClientsModule.registerAsync([GrpcProvider(GRPC_SERVICES.AUDIT_SERVICE)]),
  ],
  controllers: [AuditController],
})
export class AuditModule {}

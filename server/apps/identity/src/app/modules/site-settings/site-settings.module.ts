import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';
import { MongooseModule } from '@nestjs/mongoose';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';
import { SiteSettingsDestination } from '@common/schemas/site-settings.schema';

import { AuditOutboxModule } from '@identity/audit-outbox/audit-outbox.module';
import { SiteSettingsController } from '@identity/site-settings/controllers/site-settings.controller';
import { SiteSettingsRepository } from '@identity/site-settings/repositories/site-settings.repository';
import { SiteSettingsService } from '@identity/site-settings/services/site-settings.service';

@Module({
  imports: [
    AuditOutboxModule,
    MongooseModule.forFeature([SiteSettingsDestination]),
    ClientsModule.registerAsync([GrpcProvider(GRPC_SERVICES.MEDIA_SERVICE)]),
  ],
  controllers: [SiteSettingsController],
  providers: [SiteSettingsRepository, SiteSettingsService],
})
export class SiteSettingsModule {}

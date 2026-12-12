import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';
import { RedisModule } from '@common/configuration/redis.config';

import { InquiryController } from '@bff/inquiry/controllers/inquiry.controller';
import { InquiryCooldownService } from '@bff/inquiry/services/inquiry-cooldown.service';

@Module({
  imports: [
    RedisModule,
    ClientsModule.registerAsync([
      GrpcProvider(GRPC_SERVICES.BOOKING_SERVICE),
      GrpcProvider(GRPC_SERVICES.IDENTITY_SERVICE),
    ]),
  ],
  controllers: [InquiryController],
  providers: [InquiryCooldownService],
})
export class InquiryModule {}

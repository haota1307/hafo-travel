import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';
import { RedisModule } from '@common/configuration/redis.config';

import { InquiryController } from '@bff/inquiry/controllers/inquiry.controller';
import { InquiryCooldownGuard } from '@bff/inquiry/guards/inquiry-cooldown.guard';

@Module({
  imports: [
    RedisModule,
    ClientsModule.registerAsync([
      GrpcProvider(GRPC_SERVICES.BOOKING_SERVICE),
      GrpcProvider(GRPC_SERVICES.IDENTITY_SERVICE),
    ]),
  ],
  controllers: [InquiryController],
  providers: [InquiryCooldownGuard],
})
export class InquiryModule {}

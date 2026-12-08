import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';
import { RedisModule } from '@common/configuration/redis.config';

import { InquiryController } from '@bff/inquiry/controllers/inquiry.controller';
import { InquiryCooldownInterceptor } from '@bff/inquiry/interceptors/inquiry-cooldown.interceptor';

@Module({
  imports: [
    RedisModule,
    ClientsModule.registerAsync([
      GrpcProvider(GRPC_SERVICES.BOOKING_SERVICE),
      GrpcProvider(GRPC_SERVICES.IDENTITY_SERVICE),
    ]),
  ],
  controllers: [InquiryController],
  providers: [InquiryCooldownInterceptor],
})
export class InquiryModule {}

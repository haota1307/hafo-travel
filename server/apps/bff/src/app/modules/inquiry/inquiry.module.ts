import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';

import { InquiryController } from '@bff/inquiry/controllers/inquiry.controller';

@Module({
  imports: [
    ClientsModule.registerAsync([
      GrpcProvider(GRPC_SERVICES.BOOKING_SERVICE),
      GrpcProvider(GRPC_SERVICES.IDENTITY_SERVICE),
    ]),
  ],
  controllers: [InquiryController],
})
export class InquiryModule {}

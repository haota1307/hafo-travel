import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';

import { RefundController } from '@bff/payment/controllers/refund.controller';
import { RefundAttachmentController } from '@bff/payment/controllers/refund-attachment.controller';

@Module({
  imports: [
    ClientsModule.registerAsync([
      GrpcProvider(GRPC_SERVICES.BOOKING_SERVICE),
      GrpcProvider(GRPC_SERVICES.PAYMENT_SERVICE),
      GrpcProvider(GRPC_SERVICES.MEDIA_SERVICE),
    ]),
  ],
  controllers: [RefundController, RefundAttachmentController],
})
export class RefundModule {}

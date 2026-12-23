import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';

import { RefundController } from '@payment/refund/controllers/refund.controller';
import { RefundRepository } from '@payment/refund/repositories/refund.repository';
import { RefundAttachmentService } from '@payment/refund/services/refund-attachment.service';
import { RefundService } from '@payment/refund/services/refund.service';
import { TransactionModule } from '@payment/transaction/transaction.module';

@Module({
  imports: [
    TransactionModule,
    ClientsModule.registerAsync([GrpcProvider(GRPC_SERVICES.MEDIA_SERVICE)]),
  ],
  controllers: [RefundController],
  providers: [RefundRepository, RefundService, RefundAttachmentService],
})
export class RefundModule {}

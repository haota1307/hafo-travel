import type { Metadata, ServerUnaryCall } from '@grpc/grpc-js';
import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  PAYMENT_SERVICE_METHODS,
  PAYMENT_SERVICE_NAME,
  type SyncTransactionsRequest,
  type SyncTransactionsResponse,
} from '@common/interfaces/grpc/payment/v1/payment';
import { grpcCallContext } from '@common/utils/rpc.util';

import { PaymentSyncService } from '@payment/transaction/services/payment-sync.service';

@Controller()
export class PaymentSyncController {
  constructor(private readonly sync: PaymentSyncService) {}

  @GrpcMethod(PAYMENT_SERVICE_NAME, PAYMENT_SERVICE_METHODS.SYNC_TRANSACTIONS)
  syncTransactions(
    request: SyncTransactionsRequest,
    metadata: Metadata,
    call: ServerUnaryCall<SyncTransactionsRequest, SyncTransactionsResponse>,
  ) {
    return this.sync.syncTransactions(request, grpcCallContext(metadata, call));
  }
}

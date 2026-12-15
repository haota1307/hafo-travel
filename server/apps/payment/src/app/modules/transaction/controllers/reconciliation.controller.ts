import type { Metadata } from '@grpc/grpc-js';
import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  PAYMENT_SERVICE_METHODS,
  PAYMENT_SERVICE_NAME,
  type ReconcileTransactionRequest,
} from '@common/interfaces/grpc/payment/v1/payment';
import { grpcCallContext } from '@common/utils/rpc.util';

import { ReconciliationService } from '@payment/transaction/services/reconciliation.service';

@Controller()
export class ReconciliationController {
  constructor(private readonly reconciliations: ReconciliationService) {}

  @GrpcMethod(
    PAYMENT_SERVICE_NAME,
    PAYMENT_SERVICE_METHODS.RECONCILE_TRANSACTION,
  )
  reconcileTransaction(
    request: ReconcileTransactionRequest,
    metadata: Metadata,
  ) {
    return this.reconciliations.reconcile(
      request,
      grpcCallContext(metadata).processId,
    );
  }
}

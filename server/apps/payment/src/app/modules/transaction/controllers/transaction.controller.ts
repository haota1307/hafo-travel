import { Controller } from '@nestjs/common';
import { GrpcMethod, Payload } from '@nestjs/microservices';

import { ProcessId } from '@common/decorators/process-id.decorator';
import {
  PAYMENT_SERVICE_METHODS,
  PAYMENT_SERVICE_NAME,
  type CreatePaymentRequest,
  type PaymentId,
  type SimulateTransferRequest,
} from '@common/interfaces/grpc/payment/v1/payment';

import { IncomingTransferService } from '@payment/transaction/services/incoming-transfer.service';
import { TransactionService } from '@payment/transaction/services/transaction.service';

@Controller()
export class TransactionController {
  constructor(
    private readonly transactions: TransactionService,
    private readonly incomingTransfers: IncomingTransferService,
  ) {}

  @GrpcMethod(PAYMENT_SERVICE_NAME, PAYMENT_SERVICE_METHODS.CREATE_PAYMENT)
  createPayment(
    @Payload() request: CreatePaymentRequest,
    @ProcessId() processId: string,
  ) {
    return this.transactions.create(request, processId);
  }

  @GrpcMethod(PAYMENT_SERVICE_NAME, PAYMENT_SERVICE_METHODS.GET_PAYMENT)
  getPayment(
    @Payload() { paymentId }: PaymentId,
    @ProcessId() processId: string,
  ) {
    return this.transactions.get(paymentId, processId);
  }

  @GrpcMethod(PAYMENT_SERVICE_NAME, PAYMENT_SERVICE_METHODS.CANCEL_PAYMENT)
  cancelPayment(
    @Payload() { paymentId }: PaymentId,
    @ProcessId() processId: string,
  ) {
    return this.transactions.cancel(paymentId, processId);
  }

  @GrpcMethod(PAYMENT_SERVICE_NAME, PAYMENT_SERVICE_METHODS.SIMULATE_TRANSFER)
  simulateTransfer(
    @Payload() request: SimulateTransferRequest,
    @ProcessId() processId: string,
  ) {
    return this.incomingTransfers.receive(
      {
        ...request,
        source: 'mock',
        occurredAt: new Date(request.occurredAt),
      },
      processId,
    );
  }
}

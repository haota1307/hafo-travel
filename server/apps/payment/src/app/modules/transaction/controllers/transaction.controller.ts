import { Controller } from '@nestjs/common';
import { GrpcMethod, Payload } from '@nestjs/microservices';

import { ProcessId } from '@common/decorators/process-id.decorator';
import {
  PAYMENT_SERVICE_METHODS,
  PAYMENT_SERVICE_NAME,
  type BookingCollectionsRequest,
  type BulkCancelPaymentsRequest,
  type CancelPaymentRequest,
  type CreatePaymentRequest,
  type PaymentId,
  type ReviseBookingCollectionsRequest,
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

  @GrpcMethod(
    PAYMENT_SERVICE_NAME,
    PAYMENT_SERVICE_METHODS.GET_BOOKING_COLLECTIONS,
  )
  collections(@Payload() request: BookingCollectionsRequest) {
    return this.transactions.collections(request);
  }

  @GrpcMethod(
    PAYMENT_SERVICE_NAME,
    PAYMENT_SERVICE_METHODS.REVISE_BOOKING_COLLECTIONS,
  )
  reviseBookingCollections(
    @Payload() request: ReviseBookingCollectionsRequest,
    @ProcessId() processId: string,
  ) {
    return this.transactions.revise(request, processId);
  }

  @GrpcMethod(PAYMENT_SERVICE_NAME, PAYMENT_SERVICE_METHODS.CREATE_PAYMENT)
  createPayment(
    @Payload() request: CreatePaymentRequest,
    @ProcessId() processId: string,
  ) {
    return this.transactions.create(request, processId);
  }

  @GrpcMethod(PAYMENT_SERVICE_NAME, PAYMENT_SERVICE_METHODS.GET_PAYMENT)
  getPayment(
    @Payload() { paymentId, bookingId }: PaymentId,
    @ProcessId() processId: string,
  ) {
    return this.transactions.get(paymentId, processId, bookingId);
  }

  @GrpcMethod(PAYMENT_SERVICE_NAME, PAYMENT_SERVICE_METHODS.VOID_CASH_RECEIPT)
  voidCashReceipt(
    @Payload() request: CancelPaymentRequest,
    @ProcessId() processId: string,
  ) {
    return this.transactions.voidCashReceipt(request, processId);
  }

  @GrpcMethod(PAYMENT_SERVICE_NAME, PAYMENT_SERVICE_METHODS.CANCEL_PAYMENT)
  cancelPayment(
    @Payload() request: CancelPaymentRequest,
    @ProcessId() processId: string,
  ) {
    return this.transactions.cancel(request, processId);
  }

  @GrpcMethod(
    PAYMENT_SERVICE_NAME,
    PAYMENT_SERVICE_METHODS.BULK_CANCEL_PAYMENTS,
  )
  bulkCancelPayments(
    @Payload() request: BulkCancelPaymentsRequest,
    @ProcessId() processId: string,
  ) {
    return this.transactions.bulkCancel(request, processId);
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

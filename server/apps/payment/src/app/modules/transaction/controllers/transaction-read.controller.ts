import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  PAYMENT_SERVICE_METHODS,
  PAYMENT_SERVICE_NAME,
  type ListBookingPaymentsRequest,
  type ListPaymentsRequest,
  type ListTransactionsRequest,
  type PaymentId,
  type PaymentOverviewQuery,
  type ReceiptPeriod,
  type TransactionId,
} from '@common/interfaces/grpc/payment/v1/payment';

import { TransactionReadService } from '@payment/transaction/services/transaction-read.service';

@Controller()
export class TransactionReadController {
  constructor(private readonly transactions: TransactionReadService) {}

  @GrpcMethod(
    PAYMENT_SERVICE_NAME,
    PAYMENT_SERVICE_METHODS.LIST_BOOKING_PAYMENTS,
  )
  listBookingPayments(request: ListBookingPaymentsRequest) {
    return this.transactions.listBookingPayments(request);
  }

  @GrpcMethod(
    PAYMENT_SERVICE_NAME,
    PAYMENT_SERVICE_METHODS.GET_PAYMENT_OVERVIEW,
  )
  getPaymentOverview(request: PaymentOverviewQuery) {
    return this.transactions.overview(request);
  }

  @GrpcMethod(
    PAYMENT_SERVICE_NAME,
    PAYMENT_SERVICE_METHODS.GET_BOOKING_RECEIPT_TOTALS,
  )
  getBookingReceiptTotals(request: ReceiptPeriod) {
    return this.transactions.bookingReceiptTotals(request);
  }

  @GrpcMethod(PAYMENT_SERVICE_NAME, PAYMENT_SERVICE_METHODS.LIST_PAYMENTS)
  listPayments(request: ListPaymentsRequest) {
    return this.transactions.listPayments(request);
  }

  @GrpcMethod(PAYMENT_SERVICE_NAME, PAYMENT_SERVICE_METHODS.LIST_TRANSACTIONS)
  listTransactions(request: ListTransactionsRequest) {
    return this.transactions.list(request);
  }

  @GrpcMethod(
    PAYMENT_SERVICE_NAME,
    PAYMENT_SERVICE_METHODS.GET_PAYMENT_ACTIVITY,
  )
  getPaymentActivity({ paymentId }: PaymentId) {
    return this.transactions.activity(paymentId);
  }

  @GrpcMethod(PAYMENT_SERVICE_NAME, PAYMENT_SERVICE_METHODS.GET_TRANSACTION)
  getTransaction({ transactionId }: TransactionId) {
    return this.transactions.get(transactionId);
  }
}

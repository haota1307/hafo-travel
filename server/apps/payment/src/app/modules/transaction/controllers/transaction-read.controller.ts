import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  PAYMENT_SERVICE_METHODS,
  PAYMENT_SERVICE_NAME,
  type ListTransactionsRequest,
  type TransactionId,
} from '@common/interfaces/grpc/payment/v1/payment';

import { TransactionReadService } from '@payment/transaction/services/transaction-read.service';

@Controller()
export class TransactionReadController {
  constructor(private readonly transactions: TransactionReadService) {}

  @GrpcMethod(PAYMENT_SERVICE_NAME, PAYMENT_SERVICE_METHODS.LIST_TRANSACTIONS)
  listTransactions(request: ListTransactionsRequest) {
    return this.transactions.list(request);
  }

  @GrpcMethod(PAYMENT_SERVICE_NAME, PAYMENT_SERVICE_METHODS.GET_TRANSACTION)
  getTransaction({ transactionId }: TransactionId) {
    return this.transactions.get(transactionId);
  }
}

import type { Metadata } from '@grpc/grpc-js';
import { Observable } from 'rxjs';

export const protobufPackage = 'payment.v1';

export const protobufFileName = 'payment/v1/payment.proto';

export interface SyncTransactionsRequest {
  actorUserId: string;
  from: string;
  to: string;
}

export interface SyncTransactionsResponse {
  processed: number;
}

export interface CreatePaymentRequest {
  referenceId: string;
  collectionId: string;
  idempotencyKey: string;
  amount: number;
  description: string;
  expiresInMinutes?: number | undefined;
}

export interface PaymentId {
  paymentId: string;
}

export interface SimulateTransferRequest {
  providerTransactionId: string;
  bankCode: string;
  accountNumber: string;
  amount: number;
  content: string;
  occurredAt: string;
  code?: string | undefined;
  referenceCode?: string | undefined;
}

export interface TransferReceipt {
  transactionId: string;
}

export interface TransactionId {
  transactionId: string;
}

export interface ListTransactionsRequest {
  status?: string | undefined;
  page?: number | undefined;
  limit?: number | undefined;
}

export interface ListTransactionsResponse {
  transactions: PaymentTransaction[];
  total: number;
}

export interface ReconcileTransactionRequest {
  transactionId: string;
  actorUserId: string;
  reason: string;
  action: string;
  paymentId?: string | undefined;
}

export interface TransactionReconciliation {
  actorUserId: string;
  reason: string;
  action: string;
  performedAt: string;
}

export interface PaymentTransaction {
  transactionId: string;
  provider: string;
  providerTransactionId: string;
  referenceCode?: string | undefined;
  bankCode: string;
  accountNumber: string;
  amount: number;
  currency: string;
  content: string;
  code?: string | undefined;
  occurredAt: string;
  status: string;
  paymentId?: string | undefined;
  candidatePaymentId?: string | undefined;
  reason?: string | undefined;
  reconciliation?: TransactionReconciliation | undefined;
}

export interface ReceiveWebhookRequest {
  rawBody: Uint8Array;
  timestamp: string;
  signature: string;
}

export interface WebhookResponse {
  success: boolean;
}

export interface BankTransfer {
  bankCode: string;
  accountNumber: string;
  accountName: string;
  transferContent: string;
  qrCodeUrl: string;
}

export interface Payment {
  paymentId: string;
  referenceId: string;
  collectionId: string;
  paymentCode: string;
  amount: number;
  currency: string;
  status: string;
  expiresAt: string;
  bankTransfer?: BankTransfer | undefined;
}

export const PAYMENT_V1_PACKAGE_NAME = 'payment.v1';

export interface PaymentServiceClient {
  createPayment(
    request: CreatePaymentRequest,
    metadata?: Metadata,
  ): Observable<Payment>;
  getPayment(request: PaymentId, metadata?: Metadata): Observable<Payment>;
  cancelPayment(request: PaymentId, metadata?: Metadata): Observable<Payment>;
  simulateTransfer(
    request: SimulateTransferRequest,
    metadata?: Metadata,
  ): Observable<TransferReceipt>;
  receiveWebhook(
    request: ReceiveWebhookRequest,
    metadata?: Metadata,
  ): Observable<WebhookResponse>;
  reconcileTransaction(
    request: ReconcileTransactionRequest,
    metadata?: Metadata,
  ): Observable<TransferReceipt>;
  getTransaction(
    request: TransactionId,
    metadata?: Metadata,
  ): Observable<PaymentTransaction>;
  listTransactions(
    request: ListTransactionsRequest,
    metadata?: Metadata,
  ): Observable<ListTransactionsResponse>;
  syncTransactions(
    request: SyncTransactionsRequest,
    metadata?: Metadata,
  ): Observable<SyncTransactionsResponse>;
}

export interface PaymentServiceController {
  createPayment(
    request: CreatePaymentRequest,
    metadata?: Metadata,
  ): Promise<Payment> | Observable<Payment> | Payment;
  getPayment(
    request: PaymentId,
    metadata?: Metadata,
  ): Promise<Payment> | Observable<Payment> | Payment;
  cancelPayment(
    request: PaymentId,
    metadata?: Metadata,
  ): Promise<Payment> | Observable<Payment> | Payment;
  simulateTransfer(
    request: SimulateTransferRequest,
    metadata?: Metadata,
  ): Promise<TransferReceipt> | Observable<TransferReceipt> | TransferReceipt;
  receiveWebhook(
    request: ReceiveWebhookRequest,
    metadata?: Metadata,
  ): Promise<WebhookResponse> | Observable<WebhookResponse> | WebhookResponse;
  reconcileTransaction(
    request: ReconcileTransactionRequest,
    metadata?: Metadata,
  ): Promise<TransferReceipt> | Observable<TransferReceipt> | TransferReceipt;
  getTransaction(
    request: TransactionId,
    metadata?: Metadata,
  ):
    | Promise<PaymentTransaction>
    | Observable<PaymentTransaction>
    | PaymentTransaction;
  listTransactions(
    request: ListTransactionsRequest,
    metadata?: Metadata,
  ):
    | Promise<ListTransactionsResponse>
    | Observable<ListTransactionsResponse>
    | ListTransactionsResponse;
  syncTransactions(
    request: SyncTransactionsRequest,
    metadata?: Metadata,
  ):
    | Promise<SyncTransactionsResponse>
    | Observable<SyncTransactionsResponse>
    | SyncTransactionsResponse;
}

export const PAYMENT_SERVICE_NAME = 'PaymentService';

export const PAYMENT_SERVICE_METHODS = {
  CREATE_PAYMENT: 'CreatePayment',
  GET_PAYMENT: 'GetPayment',
  CANCEL_PAYMENT: 'CancelPayment',
  SIMULATE_TRANSFER: 'SimulateTransfer',
  RECEIVE_WEBHOOK: 'ReceiveWebhook',
  RECONCILE_TRANSACTION: 'ReconcileTransaction',
  GET_TRANSACTION: 'GetTransaction',
  LIST_TRANSACTIONS: 'ListTransactions',
  SYNC_TRANSACTIONS: 'SyncTransactions',
} as const;

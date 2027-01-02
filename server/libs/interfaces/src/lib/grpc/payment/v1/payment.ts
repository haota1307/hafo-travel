import type { Metadata } from '@grpc/grpc-js';
import { Observable } from 'rxjs';

export const protobufPackage = 'payment.v1';

export const protobufFileName = 'payment/v1/payment.proto';

export interface RefundInput {
  bookingId: string;
  amount: number;
  method: string;
  occurredAt?: string | undefined;
  reason: string;
  reasonDetail?: string | undefined;
  note?: string | undefined;
  actorUserId: string;
  idempotencyKey: string;
  bankReference?: string | undefined;
  attachmentIds: string[];
}

export interface CreateRefundRequest {
  refund?: RefundInput | undefined;
  bookingCode: string;
  bookingStatus: string;
  totalVnd: number;
  acceptedPaymentIds: string[];
  adjustmentSequence?: number | undefined;
}

export interface CreateRefundResponse {
  refund?: Refund | undefined;
  refundableVnd: number;
}

export interface RefundId {
  refundId: string;
}

export interface AppendRefundAttachmentsRequest {
  refundId: string;
  actorUserId: string;
  attachmentIds: string[];
}

export interface RemoveRefundAttachmentRequest {
  refundId: string;
  actorUserId: string;
  mediaId: string;
}

export interface VoidRefundRequest {
  refundId: string;
  actorUserId: string;
  reason: string;
}

export interface BookingRefundsRequest {
  bookingId: string;
}

export interface ListBookingRefundsResponse {
  refunds: Refund[];
}

export interface ListRefundsRequest {
  page?: number | undefined;
  limit?: number | undefined;
  search?: string | undefined;
  matchingBookingIds: string[];
  occurredFrom?: string | undefined;
  occurredTo?: string | undefined;
  method?: string | undefined;
  reason?: string | undefined;
  status?: string | undefined;
  createdBy?: string | undefined;
  sortBy?: string | undefined;
  sortOrder?: string | undefined;
}

export interface ListRefundsResponse {
  items: Refund[];
  total: number;
  createdByOptions: string[];
}

export interface Refund {
  refundId: string;
  bookingId: string;
  bookingCode: string;
  code: string;
  amount: number;
  method: string;
  occurredAt: string;
  reason: string;
  reasonDetail?: string | undefined;
  note?: string | undefined;
  createdBy: string;
  createdAt: string;
  voidedAt?: string | undefined;
  voidedBy?: string | undefined;
  voidReason?: string | undefined;
  bankReference?: string | undefined;
  attachments: RefundAttachment[];
}

export interface RefundAttachment {
  mediaId: string;
  name: string;
  mimeType: string;
  bytes: number;
  uploadedBy: string;
  uploadedAt: string;
}

export interface ReceiptPeriod {
  from: string;
  to: string;
}

export interface BookingReceiptTotal {
  bookingId: string;
  amount: number;
}

export interface BookingReceiptTotals {
  totals: BookingReceiptTotal[];
}

export interface PaymentOverviewQuery {
  from: string;
  to: string;
  granularity: string;
}

export interface PaymentOverviewBucket {
  start: string;
  amount: number;
}

export interface PaymentOverview {
  collectedAmount: number;
  buckets: PaymentOverviewBucket[];
  refundedAmount: number;
  netAmount: number;
}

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
  booking?: BookingPaymentContext | undefined;
  cash?: CashReceipt | undefined;
}

export interface CashReceipt {
  occurredAt: string;
  note?: string | undefined;
  replacePaymentId?: string | undefined;
}

export interface BookingPaymentContext {
  bookingCode: string;
  customerName: string;
  customerPhone?: string | undefined;
  customerEmail?: string | undefined;
  paymentType: string;
  createdBy: string;
  totalVnd: number;
  holdExpiresAt?: string | undefined;
  reissuePaymentId?: string | undefined;
  switchDepositPaymentId?: string | undefined;
  adjustmentSequence?: number | undefined;
}

export interface ReviseBookingCollectionsRequest {
  referenceId: string;
  holdExpiresAt?: string | undefined;
  totalVnd?: number | undefined;
  cancelled?: boolean | undefined;
  unpaidOnly?: boolean | undefined;
  closeRequests?: boolean | undefined;
  rejectedTransfer?: RejectedBookingTransfer | undefined;
  cancelledDepartureId?: string | undefined;
  cancelledCollections?: CancelledBookingCollections | undefined;
  departureChange?: BookingDepartureChange | undefined;
}

export interface BookingDepartureChange {
  id: string;
  collectionIds: string[];
}

export interface CancelledBookingCollections {
  collectionIds: string[];
}

export interface RejectedBookingTransfer {
  paymentId: string;
  transactionId: string;
  duringCustomerRequest?: boolean | undefined;
}

export type ReviseBookingCollectionsResponse = Record<string, never>;

export interface BookingCollectionsRequest {
  referenceId: string;
  collectionId?: string | undefined;
  includeCurrent?: boolean | undefined;
  includeTransferReview?: boolean | undefined;
  cancelledDepartureId?: string | undefined;
  departureChangeId?: string | undefined;
}

export interface BookingCollections {
  paidVnd: number;
  pendingVnd: number;
  original?: Payment | undefined;
  depositPaid: boolean;
  current?: Payment | undefined;
  transferNeedsReview?: boolean | undefined;
  retainedVnd?: number | undefined;
  departureCancellationApplied?: boolean | undefined;
  departureChangeApplied?: boolean | undefined;
}

export interface PaymentActivity {
  transactions: PaymentTransaction[];
  history: PaymentHistoryEntry[];
}

export interface PaymentHistoryEntry {
  action: string;
  performedAt: string;
  paymentCode: string;
  actorUserId?: string | undefined;
  reason?: string | undefined;
}

export interface PaymentId {
  paymentId: string;
  bookingId?: string | undefined;
}

export interface CancelPaymentRequest {
  paymentId: string;
  staff?: PaymentCancellation | undefined;
}

export interface PaymentCancellation {
  actorUserId: string;
  reason: string;
}

export interface BulkCancelPaymentsRequest {
  paymentIds: string[];
  staff?: PaymentCancellation | undefined;
}

export interface BulkCancelPaymentsResponse {
  results: PaymentCancellationResult[];
}

export interface PaymentCancellationResult {
  paymentId: string;
  cancelled: boolean;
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

export interface ListBookingPaymentsRequest {
  bookingId: string;
  page?: number | undefined;
  limit?: number | undefined;
}

export interface ListPaymentsRequest {
  page?: number | undefined;
  limit?: number | undefined;
  search?: string | undefined;
  paymentType?: string | undefined;
  method?: string | undefined;
  status?: string | undefined;
  createdFrom?: string | undefined;
  createdTo?: string | undefined;
  expiresFrom?: string | undefined;
  expiresTo?: string | undefined;
  sortBy?: string | undefined;
  sortOrder?: string | undefined;
}

export interface ListPaymentsResponse {
  payments: Payment[];
  total: number;
}

export interface ListTransactionsRequest {
  status?: string | undefined;
  page?: number | undefined;
  limit?: number | undefined;
  search?: string | undefined;
  method?: string | undefined;
  occurredFrom?: string | undefined;
  occurredTo?: string | undefined;
  sortBy?: string | undefined;
  sortOrder?: string | undefined;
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
  paymentCode?: string | undefined;
  referenceId?: string | undefined;
  bookingCode?: string | undefined;
  customerName?: string | undefined;
  method?: string | undefined;
  collectedBy?: string | undefined;
  note?: string | undefined;
  cashVoided?: boolean | undefined;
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
  createdAt: string;
  description: string;
  bookingCode?: string | undefined;
  customerName?: string | undefined;
  createdBy?: string | undefined;
  paymentType?: string | undefined;
  method?: string | undefined;
  paidAt?: string | undefined;
  canReissue?: boolean | undefined;
  collectionSettlement?: Payment | undefined;
}

export const PAYMENT_V1_PACKAGE_NAME = 'payment.v1';

export interface PaymentServiceClient {
  getBookingCollections(
    request: BookingCollectionsRequest,
    metadata?: Metadata,
  ): Observable<BookingCollections>;
  reviseBookingCollections(
    request: ReviseBookingCollectionsRequest,
    metadata?: Metadata,
  ): Observable<ReviseBookingCollectionsResponse>;
  createPayment(
    request: CreatePaymentRequest,
    metadata?: Metadata,
  ): Observable<Payment>;
  getPaymentOverview(
    request: PaymentOverviewQuery,
    metadata?: Metadata,
  ): Observable<PaymentOverview>;
  getBookingReceiptTotals(
    request: ReceiptPeriod,
    metadata?: Metadata,
  ): Observable<BookingReceiptTotals>;
  getPaymentActivity(
    request: PaymentId,
    metadata?: Metadata,
  ): Observable<PaymentActivity>;
  getPayment(request: PaymentId, metadata?: Metadata): Observable<Payment>;
  listBookingPayments(
    request: ListBookingPaymentsRequest,
    metadata?: Metadata,
  ): Observable<ListPaymentsResponse>;
  listPayments(
    request: ListPaymentsRequest,
    metadata?: Metadata,
  ): Observable<ListPaymentsResponse>;
  cancelPayment(
    request: CancelPaymentRequest,
    metadata?: Metadata,
  ): Observable<Payment>;
  bulkCancelPayments(
    request: BulkCancelPaymentsRequest,
    metadata?: Metadata,
  ): Observable<BulkCancelPaymentsResponse>;
  voidCashReceipt(
    request: CancelPaymentRequest,
    metadata?: Metadata,
  ): Observable<Payment>;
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
  createRefund(
    request: CreateRefundRequest,
    metadata?: Metadata,
  ): Observable<CreateRefundResponse>;
  findRefundByOperation(
    request: CreateRefundRequest,
    metadata?: Metadata,
  ): Observable<CreateRefundResponse>;
  listBookingRefunds(
    request: BookingRefundsRequest,
    metadata?: Metadata,
  ): Observable<ListBookingRefundsResponse>;
  listRefunds(
    request: ListRefundsRequest,
    metadata?: Metadata,
  ): Observable<ListRefundsResponse>;
  getRefund(request: RefundId, metadata?: Metadata): Observable<Refund>;
  appendRefundAttachments(
    request: AppendRefundAttachmentsRequest,
    metadata?: Metadata,
  ): Observable<Refund>;
  removeRefundAttachment(
    request: RemoveRefundAttachmentRequest,
    metadata?: Metadata,
  ): Observable<Refund>;
  voidRefund(
    request: VoidRefundRequest,
    metadata?: Metadata,
  ): Observable<Refund>;
}

export interface PaymentServiceController {
  getBookingCollections(
    request: BookingCollectionsRequest,
    metadata?: Metadata,
  ):
    | Promise<BookingCollections>
    | Observable<BookingCollections>
    | BookingCollections;
  reviseBookingCollections(
    request: ReviseBookingCollectionsRequest,
    metadata?: Metadata,
  ):
    | Promise<ReviseBookingCollectionsResponse>
    | Observable<ReviseBookingCollectionsResponse>
    | ReviseBookingCollectionsResponse;
  createPayment(
    request: CreatePaymentRequest,
    metadata?: Metadata,
  ): Promise<Payment> | Observable<Payment> | Payment;
  getPaymentOverview(
    request: PaymentOverviewQuery,
    metadata?: Metadata,
  ): Promise<PaymentOverview> | Observable<PaymentOverview> | PaymentOverview;
  getBookingReceiptTotals(
    request: ReceiptPeriod,
    metadata?: Metadata,
  ):
    | Promise<BookingReceiptTotals>
    | Observable<BookingReceiptTotals>
    | BookingReceiptTotals;
  getPaymentActivity(
    request: PaymentId,
    metadata?: Metadata,
  ): Promise<PaymentActivity> | Observable<PaymentActivity> | PaymentActivity;
  getPayment(
    request: PaymentId,
    metadata?: Metadata,
  ): Promise<Payment> | Observable<Payment> | Payment;
  listBookingPayments(
    request: ListBookingPaymentsRequest,
    metadata?: Metadata,
  ):
    | Promise<ListPaymentsResponse>
    | Observable<ListPaymentsResponse>
    | ListPaymentsResponse;
  listPayments(
    request: ListPaymentsRequest,
    metadata?: Metadata,
  ):
    | Promise<ListPaymentsResponse>
    | Observable<ListPaymentsResponse>
    | ListPaymentsResponse;
  cancelPayment(
    request: CancelPaymentRequest,
    metadata?: Metadata,
  ): Promise<Payment> | Observable<Payment> | Payment;
  bulkCancelPayments(
    request: BulkCancelPaymentsRequest,
    metadata?: Metadata,
  ):
    | Promise<BulkCancelPaymentsResponse>
    | Observable<BulkCancelPaymentsResponse>
    | BulkCancelPaymentsResponse;
  voidCashReceipt(
    request: CancelPaymentRequest,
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
  createRefund(
    request: CreateRefundRequest,
    metadata?: Metadata,
  ):
    | Promise<CreateRefundResponse>
    | Observable<CreateRefundResponse>
    | CreateRefundResponse;
  findRefundByOperation(
    request: CreateRefundRequest,
    metadata?: Metadata,
  ):
    | Promise<CreateRefundResponse>
    | Observable<CreateRefundResponse>
    | CreateRefundResponse;
  listBookingRefunds(
    request: BookingRefundsRequest,
    metadata?: Metadata,
  ):
    | Promise<ListBookingRefundsResponse>
    | Observable<ListBookingRefundsResponse>
    | ListBookingRefundsResponse;
  listRefunds(
    request: ListRefundsRequest,
    metadata?: Metadata,
  ):
    | Promise<ListRefundsResponse>
    | Observable<ListRefundsResponse>
    | ListRefundsResponse;
  getRefund(
    request: RefundId,
    metadata?: Metadata,
  ): Promise<Refund> | Observable<Refund> | Refund;
  appendRefundAttachments(
    request: AppendRefundAttachmentsRequest,
    metadata?: Metadata,
  ): Promise<Refund> | Observable<Refund> | Refund;
  removeRefundAttachment(
    request: RemoveRefundAttachmentRequest,
    metadata?: Metadata,
  ): Promise<Refund> | Observable<Refund> | Refund;
  voidRefund(
    request: VoidRefundRequest,
    metadata?: Metadata,
  ): Promise<Refund> | Observable<Refund> | Refund;
}

export const PAYMENT_SERVICE_NAME = 'PaymentService';

export const PAYMENT_SERVICE_METHODS = {
  GET_BOOKING_COLLECTIONS: 'GetBookingCollections',
  REVISE_BOOKING_COLLECTIONS: 'ReviseBookingCollections',
  CREATE_PAYMENT: 'CreatePayment',
  GET_PAYMENT_OVERVIEW: 'GetPaymentOverview',
  GET_BOOKING_RECEIPT_TOTALS: 'GetBookingReceiptTotals',
  GET_PAYMENT_ACTIVITY: 'GetPaymentActivity',
  GET_PAYMENT: 'GetPayment',
  LIST_BOOKING_PAYMENTS: 'ListBookingPayments',
  LIST_PAYMENTS: 'ListPayments',
  CANCEL_PAYMENT: 'CancelPayment',
  BULK_CANCEL_PAYMENTS: 'BulkCancelPayments',
  VOID_CASH_RECEIPT: 'VoidCashReceipt',
  SIMULATE_TRANSFER: 'SimulateTransfer',
  RECEIVE_WEBHOOK: 'ReceiveWebhook',
  RECONCILE_TRANSACTION: 'ReconcileTransaction',
  GET_TRANSACTION: 'GetTransaction',
  LIST_TRANSACTIONS: 'ListTransactions',
  SYNC_TRANSACTIONS: 'SyncTransactions',
  CREATE_REFUND: 'CreateRefund',
  FIND_REFUND_BY_OPERATION: 'FindRefundByOperation',
  LIST_BOOKING_REFUNDS: 'ListBookingRefunds',
  LIST_REFUNDS: 'ListRefunds',
  GET_REFUND: 'GetRefund',
  APPEND_REFUND_ATTACHMENTS: 'AppendRefundAttachments',
  REMOVE_REFUND_ATTACHMENT: 'RemoveRefundAttachment',
  VOID_REFUND: 'VoidRefund',
} as const;

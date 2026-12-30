import type { Metadata, ServerUnaryCall } from '@grpc/grpc-js';
import { Controller } from '@nestjs/common';
import { GrpcMethod, Payload } from '@nestjs/microservices';

import { ProcessId } from '@common/decorators/process-id.decorator';
import {
  PAYMENT_SERVICE_METHODS,
  PAYMENT_SERVICE_NAME,
  type AppendRefundAttachmentsRequest,
  type BookingRefundsRequest,
  type CreateRefundRequest,
  type CreateRefundResponse,
  type ListRefundsRequest,
  type Refund,
  type RefundId,
  type RemoveRefundAttachmentRequest,
  type VoidRefundRequest,
} from '@common/interfaces/grpc/payment/v1/payment';
import { grpcCallContext } from '@common/utils/rpc.util';

import { RefundService } from '@payment/refund/services/refund.service';

@Controller()
export class RefundController {
  constructor(private readonly refunds: RefundService) {}

  @GrpcMethod(PAYMENT_SERVICE_NAME, PAYMENT_SERVICE_METHODS.CREATE_REFUND)
  create(
    request: CreateRefundRequest,
    metadata: Metadata,
    call: ServerUnaryCall<CreateRefundRequest, CreateRefundResponse>,
  ) {
    return this.refunds.create(request, grpcCallContext(metadata, call));
  }

  @GrpcMethod(
    PAYMENT_SERVICE_NAME,
    PAYMENT_SERVICE_METHODS.FIND_REFUND_BY_OPERATION,
  )
  findRefundByOperation(@Payload() request: CreateRefundRequest) {
    return this.refunds.findByOperation(request);
  }

  @GrpcMethod(
    PAYMENT_SERVICE_NAME,
    PAYMENT_SERVICE_METHODS.LIST_BOOKING_REFUNDS,
  )
  listBookingRefunds(@Payload() { bookingId }: BookingRefundsRequest) {
    return this.refunds.list(bookingId);
  }

  @GrpcMethod(PAYMENT_SERVICE_NAME, PAYMENT_SERVICE_METHODS.LIST_REFUNDS)
  listRefunds(@Payload() request: ListRefundsRequest) {
    return this.refunds.listRefunds(request);
  }

  @GrpcMethod(PAYMENT_SERVICE_NAME, PAYMENT_SERVICE_METHODS.GET_REFUND)
  get(@Payload() { refundId }: RefundId) {
    return this.refunds.get(refundId);
  }

  @GrpcMethod(
    PAYMENT_SERVICE_NAME,
    PAYMENT_SERVICE_METHODS.APPEND_REFUND_ATTACHMENTS,
  )
  appendAttachments(
    request: AppendRefundAttachmentsRequest,
    metadata: Metadata,
    call: ServerUnaryCall<AppendRefundAttachmentsRequest, Refund>,
  ) {
    return this.refunds.appendAttachments(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(
    PAYMENT_SERVICE_NAME,
    PAYMENT_SERVICE_METHODS.REMOVE_REFUND_ATTACHMENT,
  )
  removeAttachment(
    @Payload() request: RemoveRefundAttachmentRequest,
    @ProcessId() processId: string,
  ) {
    return this.refunds.removeAttachment(request, processId);
  }

  @GrpcMethod(PAYMENT_SERVICE_NAME, PAYMENT_SERVICE_METHODS.VOID_REFUND)
  voidRefund(
    @Payload() request: VoidRefundRequest,
    @ProcessId() processId: string,
  ) {
    return this.refunds.voidRefund(request, processId);
  }
}

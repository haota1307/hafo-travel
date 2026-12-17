import type { Metadata, ServerUnaryCall } from '@grpc/grpc-js';
import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  INQUIRY_SERVICE_METHODS,
  INQUIRY_SERVICE_NAME,
  type BulkDeleteInquiriesRequest,
  type BulkUpdateInquiriesRequest,
  type BulkUpdateInquiriesResponse,
  type CreateManagedInquiryRequest,
  type CreatePublicInquiryRequest,
  type DeleteInquiryRequest,
  type Inquiry,
  type InquiryId,
  type ListInquiriesRequest,
  type UpdateInquiryRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import { grpcCallContext } from '@common/utils/rpc.util';

import { InquiryService } from '@booking/inquiry/services/inquiry.service';

@Controller()
export class InquiryController {
  constructor(private readonly inquiries: InquiryService) {}

  @GrpcMethod(
    INQUIRY_SERVICE_NAME,
    INQUIRY_SERVICE_METHODS.CREATE_PUBLIC_INQUIRY,
  )
  createPublicInquiry(request: CreatePublicInquiryRequest, metadata: Metadata) {
    return this.inquiries.createPublic(
      request,
      false,
      grpcCallContext(metadata).processId,
    );
  }

  @GrpcMethod(
    INQUIRY_SERVICE_NAME,
    INQUIRY_SERVICE_METHODS.REPLAY_PUBLIC_INQUIRY,
  )
  async replayPublicInquiry(request: CreatePublicInquiryRequest) {
    const { id } = await this.inquiries.createPublic(request, true);

    return { id };
  }

  @GrpcMethod(
    INQUIRY_SERVICE_NAME,
    INQUIRY_SERVICE_METHODS.CREATE_MANAGED_INQUIRY,
  )
  createManagedInquiry(
    request: CreateManagedInquiryRequest,
    metadata: Metadata,
    call: ServerUnaryCall<CreateManagedInquiryRequest, Inquiry>,
  ) {
    return this.inquiries.createManaged(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(INQUIRY_SERVICE_NAME, INQUIRY_SERVICE_METHODS.LIST_INQUIRIES)
  listInquiries(request: ListInquiriesRequest) {
    return this.inquiries.list(request);
  }

  @GrpcMethod(INQUIRY_SERVICE_NAME, INQUIRY_SERVICE_METHODS.GET_INQUIRY)
  getInquiry({ id }: InquiryId) {
    return this.inquiries.get(id);
  }

  @GrpcMethod(INQUIRY_SERVICE_NAME, INQUIRY_SERVICE_METHODS.DELETE_INQUIRY)
  deleteInquiry({ id, actorUserId }: DeleteInquiryRequest, metadata: Metadata) {
    return this.inquiries.delete(
      id,
      actorUserId,
      grpcCallContext(metadata).processId,
    );
  }

  @GrpcMethod(
    INQUIRY_SERVICE_NAME,
    INQUIRY_SERVICE_METHODS.BULK_DELETE_INQUIRIES,
  )
  bulkDeleteInquiries(request: BulkDeleteInquiriesRequest, metadata: Metadata) {
    return this.inquiries.bulkDelete(
      request,
      grpcCallContext(metadata).processId,
    );
  }

  @GrpcMethod(INQUIRY_SERVICE_NAME, INQUIRY_SERVICE_METHODS.UPDATE_INQUIRY)
  updateInquiry(
    request: UpdateInquiryRequest,
    metadata: Metadata,
    call: ServerUnaryCall<UpdateInquiryRequest, Inquiry>,
  ) {
    return this.inquiries.update(request, grpcCallContext(metadata, call));
  }

  @GrpcMethod(
    INQUIRY_SERVICE_NAME,
    INQUIRY_SERVICE_METHODS.BULK_UPDATE_INQUIRIES,
  )
  bulkUpdateInquiries(
    request: BulkUpdateInquiriesRequest,
    metadata: Metadata,
    call: ServerUnaryCall<
      BulkUpdateInquiriesRequest,
      BulkUpdateInquiriesResponse
    >,
  ) {
    return this.inquiries.bulkUpdate(request, grpcCallContext(metadata, call));
  }

  @GrpcMethod(
    INQUIRY_SERVICE_NAME,
    INQUIRY_SERVICE_METHODS.GET_INQUIRY_OVERVIEW,
  )
  getInquiryOverview() {
    return this.inquiries.overview();
  }
}

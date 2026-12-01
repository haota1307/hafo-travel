import type { Metadata, ServerUnaryCall } from '@grpc/grpc-js';
import { grpcCallContext } from '@common/utils/rpc.util';
import { Controller } from '@nestjs/common';
import { GrpcMethod, Payload } from '@nestjs/microservices';

import { ProcessId } from '@common/decorators/process-id.decorator';
import {
  IDENTITY_SERVICE_METHODS,
  IDENTITY_SERVICE_NAME,
  type InternalUserResponse,
  type InternalUserTarget,
  type ListInternalUsersRequest,
  type ListInternalUsersResponse,
  type ListInquiryOwnersRequest,
  type ListInquiryOwnersResponse,
  type SetInternalUserRoleRequest,
  type SetInternalUserStatusRequest,
  type UpdateInternalUserRequest,
} from '@common/interfaces/grpc/identity/v1/identity';

import { ManagedAccountService } from '@identity/user/services/managed-account.service';

@Controller()
export class InternalUserController {
  constructor(private readonly users: ManagedAccountService) {}

  @GrpcMethod(
    IDENTITY_SERVICE_NAME,
    IDENTITY_SERVICE_METHODS.LIST_INQUIRY_OWNERS,
  )
  async listInquiryOwners({
    userId,
  }: ListInquiryOwnersRequest): Promise<ListInquiryOwnersResponse> {
    return { items: await this.users.listInquiryOwners(userId) };
  }

  @GrpcMethod(
    IDENTITY_SERVICE_NAME,
    IDENTITY_SERVICE_METHODS.LIST_INTERNAL_USERS,
  )
  async list(
    request: ListInternalUsersRequest,
  ): Promise<ListInternalUsersResponse> {
    return { users: await this.users.list(request) };
  }

  @GrpcMethod(IDENTITY_SERVICE_NAME, IDENTITY_SERVICE_METHODS.GET_INTERNAL_USER)
  async get(request: InternalUserTarget): Promise<InternalUserResponse> {
    return { user: await this.users.get(request) };
  }

  @GrpcMethod(
    IDENTITY_SERVICE_NAME,
    IDENTITY_SERVICE_METHODS.UPDATE_INTERNAL_USER,
  )
  async update(
    request: UpdateInternalUserRequest,
    metadata: Metadata,
    call: ServerUnaryCall<UpdateInternalUserRequest, InternalUserResponse>,
  ): Promise<InternalUserResponse> {
    return {
      user: await this.users.updateProfile(
        request,
        grpcCallContext(metadata, call),
      ),
    };
  }

  @GrpcMethod(
    IDENTITY_SERVICE_NAME,
    IDENTITY_SERVICE_METHODS.SET_INTERNAL_USER_ROLE,
  )
  async setRole(
    @Payload() request: SetInternalUserRoleRequest,
    @ProcessId() processId: string,
  ): Promise<InternalUserResponse> {
    return { user: await this.users.setRole(request, processId) };
  }

  @GrpcMethod(
    IDENTITY_SERVICE_NAME,
    IDENTITY_SERVICE_METHODS.SET_INTERNAL_USER_STATUS,
  )
  async setStatus(
    @Payload() request: SetInternalUserStatusRequest,
    @ProcessId() processId: string,
  ): Promise<InternalUserResponse> {
    return { user: await this.users.setStatus(request, processId) };
  }
}

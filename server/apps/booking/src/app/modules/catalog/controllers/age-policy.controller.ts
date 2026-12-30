import type { Metadata, ServerUnaryCall } from '@grpc/grpc-js';
import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  AGE_POLICY_SERVICE_METHODS,
  AGE_POLICY_SERVICE_NAME,
  type AgePolicy,
  type CatalogUsageQuery,
  type WriteAgePolicyRequest,
  type AgePolicyActionRequest,
  type AgePolicyId,
} from '@common/interfaces/grpc/booking/v1/booking';
import { grpcCallContext } from '@common/utils/rpc.util';
import { AgePolicyService } from '@booking/catalog/services/age-policy.service';

@Controller()
export class AgePolicyController {
  constructor(private readonly agePolicies: AgePolicyService) {}

  @GrpcMethod(
    AGE_POLICY_SERVICE_NAME,
    AGE_POLICY_SERVICE_METHODS.LIST_AGE_POLICIES,
  )
  listAgePolicies() {
    return this.agePolicies.list();
  }

  @GrpcMethod(
    AGE_POLICY_SERVICE_NAME,
    AGE_POLICY_SERVICE_METHODS.GET_AGE_POLICY_USAGE,
  )
  getAgePolicyUsage(request: CatalogUsageQuery) {
    return this.agePolicies.usage(request);
  }

  @GrpcMethod(
    AGE_POLICY_SERVICE_NAME,
    AGE_POLICY_SERVICE_METHODS.SAVE_AGE_POLICY,
  )
  saveAgePolicy(
    request: WriteAgePolicyRequest,
    metadata: Metadata,
    call: ServerUnaryCall<WriteAgePolicyRequest, AgePolicy>,
  ) {
    return this.agePolicies.save(request, grpcCallContext(metadata, call));
  }

  @GrpcMethod(
    AGE_POLICY_SERVICE_NAME,
    AGE_POLICY_SERVICE_METHODS.SET_DEFAULT_AGE_POLICY,
  )
  setDefaultAgePolicy(
    request: AgePolicyActionRequest,
    metadata: Metadata,
    call: ServerUnaryCall<AgePolicyActionRequest, AgePolicy>,
  ) {
    return this.agePolicies.setDefault(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(
    AGE_POLICY_SERVICE_NAME,
    AGE_POLICY_SERVICE_METHODS.DELETE_AGE_POLICY,
  )
  deleteAgePolicy(
    request: AgePolicyActionRequest,
    metadata: Metadata,
    call: ServerUnaryCall<AgePolicyActionRequest, AgePolicyId>,
  ) {
    return this.agePolicies.delete(request, grpcCallContext(metadata, call));
  }
}

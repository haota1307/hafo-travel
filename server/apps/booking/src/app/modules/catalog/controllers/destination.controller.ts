import type { Metadata, ServerUnaryCall } from '@grpc/grpc-js';
import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  DESTINATION_SERVICE_METHODS,
  DESTINATION_SERVICE_NAME,
  type CatalogUsageQuery,
  type Destination,
  type WriteDestinationRequest,
  type DeleteDestinationRequest,
  type DestinationId,
} from '@common/interfaces/grpc/booking/v1/booking';
import { grpcCallContext } from '@common/utils/rpc.util';
import { DestinationService } from '@booking/catalog/services/destination.service';

@Controller()
export class DestinationController {
  constructor(private readonly destinations: DestinationService) {}

  @GrpcMethod(
    DESTINATION_SERVICE_NAME,
    DESTINATION_SERVICE_METHODS.LIST_DESTINATIONS,
  )
  listDestinations() {
    return this.destinations.list();
  }

  @GrpcMethod(
    DESTINATION_SERVICE_NAME,
    DESTINATION_SERVICE_METHODS.GET_DESTINATION_USAGE,
  )
  getDestinationUsage(request: CatalogUsageQuery) {
    return this.destinations.usage(request);
  }

  @GrpcMethod(
    DESTINATION_SERVICE_NAME,
    DESTINATION_SERVICE_METHODS.SAVE_DESTINATION,
  )
  saveDestination(
    request: WriteDestinationRequest,
    metadata: Metadata,
    call: ServerUnaryCall<WriteDestinationRequest, Destination>,
  ) {
    return this.destinations.save(request, grpcCallContext(metadata, call));
  }

  @GrpcMethod(
    DESTINATION_SERVICE_NAME,
    DESTINATION_SERVICE_METHODS.DELETE_DESTINATION,
  )
  deleteDestination(
    request: DeleteDestinationRequest,
    metadata: Metadata,
    call: ServerUnaryCall<DeleteDestinationRequest, DestinationId>,
  ) {
    return this.destinations.delete(request, grpcCallContext(metadata, call));
  }
}

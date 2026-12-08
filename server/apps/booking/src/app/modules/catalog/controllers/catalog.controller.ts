import type { Metadata, ServerUnaryCall } from '@grpc/grpc-js';
import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  CATALOG_SERVICE_METHODS,
  CATALOG_SERVICE_NAME,
  type BulkDeleteToursRequest,
  type CreateTourRequest,
  type PublicTourListQuery,
  type PublicTourRequest,
  type TourDetail,
  type TourListQuery,
  type TourLocaleRequest,
  type UpdateTourGuestAgeRulesRequest,
  type WriteTourPageRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import { grpcCallContext } from '@common/utils/rpc.util';

import { CatalogService } from '@booking/catalog/services/catalog.service';

@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @GrpcMethod(CATALOG_SERVICE_NAME, CATALOG_SERVICE_METHODS.LIST_TOURS)
  listTours(request: TourListQuery) {
    return this.catalog.list(request);
  }

  @GrpcMethod(CATALOG_SERVICE_NAME, CATALOG_SERVICE_METHODS.GET_TOUR)
  getTour(request: TourLocaleRequest) {
    return this.catalog.get(request);
  }

  @GrpcMethod(CATALOG_SERVICE_NAME, CATALOG_SERVICE_METHODS.CREATE_TOUR)
  createTour(request: CreateTourRequest) {
    return this.catalog.create(request);
  }

  @GrpcMethod(
    CATALOG_SERVICE_NAME,
    CATALOG_SERVICE_METHODS.UPDATE_TOUR_GUEST_AGE_RULES,
  )
  updateTourGuestAgeRules(request: UpdateTourGuestAgeRulesRequest) {
    return this.catalog.updateGuestAgeRules(request);
  }

  @GrpcMethod(CATALOG_SERVICE_NAME, CATALOG_SERVICE_METHODS.BULK_DELETE_TOURS)
  bulkDeleteTours(request: BulkDeleteToursRequest) {
    return this.catalog.bulkDelete(request);
  }

  @GrpcMethod(CATALOG_SERVICE_NAME, CATALOG_SERVICE_METHODS.SAVE_TOUR_DRAFT)
  saveTourDraft(
    request: WriteTourPageRequest,
    metadata: Metadata,
    call: ServerUnaryCall<WriteTourPageRequest, TourDetail>,
  ) {
    return this.catalog.write(request, false, grpcCallContext(metadata, call));
  }

  @GrpcMethod(CATALOG_SERVICE_NAME, CATALOG_SERVICE_METHODS.PUBLISH_TOUR)
  publishTour(
    request: WriteTourPageRequest,
    metadata: Metadata,
    call: ServerUnaryCall<WriteTourPageRequest, TourDetail>,
  ) {
    return this.catalog.write(request, true, grpcCallContext(metadata, call));
  }

  @GrpcMethod(CATALOG_SERVICE_NAME, CATALOG_SERVICE_METHODS.LIST_PUBLIC_TOURS)
  listPublicTours(request: PublicTourListQuery) {
    return this.catalog.listPublic(request);
  }

  @GrpcMethod(CATALOG_SERVICE_NAME, CATALOG_SERVICE_METHODS.GET_PUBLIC_TOUR)
  getPublicTour(request: PublicTourRequest) {
    return this.catalog.getPublic(request);
  }
}
